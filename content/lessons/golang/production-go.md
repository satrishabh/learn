**Baseline:** Go 1.24 or later (examples tested with Go 1.27). **Prerequisites:** "HTTP services in Go" and
"Goroutines and channels", including `context.WithTimeout`.

## What you will learn
You will carry a `context.Context` through a request, shut a server down without dropping in-flight requests,
write structured logs with `log/slog`, and profile a running service safely with pprof.

## Context: deadlines and cancellation travel together
Every incoming request has a context, `r.Context()`. The server cancels it when the client disconnects. Pass it as
the first argument to every function that does I/O, and use the `...Context` variants of library calls, such as
`db.QueryContext` and `http.NewRequestWithContext`. A cancelled request then stops its database query too,
instead of finishing work nobody will read.

- Set a timeout on everything that waits: `http.Client{Timeout: ...}`, or `context.WithTimeout` per call. The
  zero-value `http.Client` and `http.DefaultClient` never time out.
- Always `defer cancel()`. Forgetting it keeps the context and its timer alive until the deadline passes or the
  parent is cancelled. For a `WithCancel` context, that can be the life of the process.
- Use context values only for request-scoped data such as a trace ID, never for optional parameters.
- To keep a request's values but outlive its cancellation, for example to finish an audit write, use
  `context.WithoutCancel(ctx)`.

## Graceful shutdown
Kubernetes and most process managers send `SIGTERM`, wait a grace period (30 seconds by default in Kubernetes),
then send `SIGKILL`. A graceful shutdown uses that window:

1. `signal.NotifyContext` turns `SIGTERM` and `os.Interrupt` (Ctrl+C) into a cancelled context.
2. `srv.Shutdown(ctx)` closes the listeners, so new connections are refused, then waits for in-flight requests
   to finish and for idle connections to close.
3. Give `Shutdown` its own timeout, shorter than the grace period. If it runs out, `Shutdown` returns the
   context's error and you exit anyway.

Two traps. First, `ListenAndServe` returns `http.ErrServerClosed` as soon as `Shutdown` starts. If `main` returns
at that point, in-flight requests are cut off, so wait for `Shutdown` itself to return. Second, `Shutdown` does
not wait for hijacked connections such as WebSockets. Track and close those yourself.

## Structured logs with slog
`log/slog` writes key-value records. A JSON handler produces one JSON object per line, which log platforms can
filter by field: `level="ERROR" AND service="progress-service"`.

- Build the logger once and pass it in. `logger.With("service", "progress-service")` adds fields to every record.
- Log events with fields, not formatted strings: `log.Info("request", "status", 200)`, not
  `log.Info(fmt.Sprintf("status %d", 200))`.
- `HandlerOptions.Level` sets the minimum level. `ReplaceAttr` can rename, drop or redact attributes, such as an
  `authorization` header.

## Profiling and the runtime in containers
`import _ "net/http/pprof"` registers handlers under `/debug/pprof/` on `http.DefaultServeMux`. Serve them on a
separate, internal-only listener, never on the public port:

```go
go func() { log.Println(http.ListenAndServe("localhost:6060", nil)) }()
```

Then `go tool pprof -http=:8081 "http://localhost:6060/debug/pprof/profile?seconds=30"` records 30 seconds of
CPU and opens a flame graph. Use `/debug/pprof/heap` for memory and `/debug/pprof/goroutine?debug=2` to find
goroutine leaks.

In containers, set `GOMEMLIMIT` a little below the memory limit, so the garbage collector works harder before the
container is killed. Since Go 1.25, the runtime on Linux also sets `GOMAXPROCS` from the container's CPU limit.

## Worked example
This `progress-service` logs JSON, serves one slow endpoint, and shuts down while a request is in flight. A real
`SIGTERM` is awkward to send from inside a demo, so it cancels the signal context after 100 ms instead. In
production, delete those lines and press Ctrl+C or run `kill -TERM <pid>`. In a new module, save as `main.go`:

```go
package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"
)

// slowProgress stands in for a handler that calls a database.
func slowProgress(w http.ResponseWriter, r *http.Request) {
	select {
	case <-time.After(300 * time.Millisecond):
		w.Header().Set("Content-Type", "application/json")
		fmt.Fprintln(w, `{"completed":12}`)
	case <-r.Context().Done(): // the client went away: stop working
		return
	}
}

// statusRecorder remembers the status code a handler wrote.
type statusRecorder struct {
	http.ResponseWriter
	status int
}

func (s *statusRecorder) WriteHeader(code int) {
	s.status = code
	s.ResponseWriter.WriteHeader(code)
}

func logRequests(log *slog.Logger, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		rec := &statusRecorder{ResponseWriter: w, status: http.StatusOK}
		next.ServeHTTP(rec, r)
		log.Info("request", "method", r.Method, "path", r.URL.Path, "status", rec.status)
	})
}

func main() {
	// JSON logs on stdout. Dropping "time" keeps this demo's output repeatable.
	log := slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{
		ReplaceAttr: func(groups []string, a slog.Attr) slog.Attr {
			if a.Key == slog.TimeKey {
				return slog.Attr{}
			}
			return a
		},
	})).With("service", "progress-service")

	mux := http.NewServeMux()
	mux.HandleFunc("GET /progress", slowProgress)
	srv := &http.Server{
		Handler:           logRequests(log, mux),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       10 * time.Second,
		WriteTimeout:      10 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	ln, err := net.Listen("tcp", "127.0.0.1:0") // port 0: pick any free port
	if err != nil {
		log.Error("listen failed", "err", err)
		os.Exit(1)
	}
	url := "http://" + ln.Addr().String() + "/progress"

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	serveErr := make(chan error, 1)
	go func() { serveErr <- srv.Serve(ln) }()
	log.Info("listening")

	// Demo only: one slow request in flight, then a fake SIGTERM 100 ms later.
	client := &http.Client{Timeout: 2 * time.Second}
	got := make(chan string, 1)
	go func() {
		resp, err := client.Get(url)
		if err != nil {
			got <- "error: " + err.Error()
			return
		}
		resp.Body.Close()
		got <- resp.Status
	}()
	ctx, simulateSignal := context.WithCancel(ctx)
	time.AfterFunc(100*time.Millisecond, simulateSignal)

	select {
	case <-ctx.Done():
		log.Info("shutting down")
	case err := <-serveErr:
		log.Error("server failed", "err", err)
		os.Exit(1)
	}

	// Stop accepting connections, then wait up to 5 s for in-flight requests.
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := srv.Shutdown(shutdownCtx); err != nil {
		log.Error("shutdown incomplete", "err", err)
	}
	if err := <-serveErr; !errors.Is(err, http.ErrServerClosed) {
		log.Error("unexpected serve error", "err", err)
	}

	fmt.Println("in-flight request:", <-got)
	_, err = client.Get(url)
	fmt.Println("new request refused:", err != nil)
	log.Info("stopped")
}
```

Run `go vet ./...`, then `go run .`. Expected output:

```text
{"level":"INFO","msg":"listening","service":"progress-service"}
{"level":"INFO","msg":"shutting down","service":"progress-service"}
{"level":"INFO","msg":"request","service":"progress-service","method":"GET","path":"/progress","status":200}
in-flight request: 200 OK
new request refused: true
{"level":"INFO","msg":"stopped","service":"progress-service"}
```

Shutdown started at 100 ms, but the request that arrived before it still finished at 300 ms with `200 OK`.
Only then did `Shutdown` return. A request sent after shutdown could not connect at all.

## Practice and self-review
- Change the shutdown timeout to 100 ms. What does `Shutdown` return, and what happens to the slow request?
- Replace `srv.Shutdown(shutdownCtx)` with `srv.Close()`. What does the client see now?
- Add a `duration` field to the request log, and a `request_id` read from an `X-Request-ID` header.
- Add a `GET /ready` endpoint that returns `503` once shutdown has begun. Why does a load balancer need that?
- Start the pprof listener on `localhost:6060`, put load on `/progress`, and capture a goroutine profile. How many
  goroutines does each waiting request use?

## References
- [Package context](https://pkg.go.dev/context)
- [Package net/http: Server.Shutdown](https://pkg.go.dev/net/http#Server.Shutdown)
- [Structured logging with slog](https://go.dev/blog/slog)
- [Package net/http/pprof](https://pkg.go.dev/net/http/pprof)
