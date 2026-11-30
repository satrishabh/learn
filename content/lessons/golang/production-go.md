## Graceful shutdown

**Graceful shutdown** drains in-flight requests:

```go
ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
defer stop()

go func() { _ = srv.ListenAndServe() }()
<-ctx.Done()

shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
defer cancel()
_ = srv.Shutdown(shutdownCtx)
```

## Logging and profiling

**Structured logging** with the standard `log/slog`:

```go
slog.Info("lesson completed", "user", userID, "lesson", lessonID)
```

**Profiling** with pprof:

```go
import _ "net/http/pprof"
```

```bash
go tool pprof http://localhost:6060/debug/pprof/profile?seconds=30
```

Also: pass `context.Context` as the first argument everywhere, set timeouts on every HTTP client and server, and lint with `golangci-lint`.