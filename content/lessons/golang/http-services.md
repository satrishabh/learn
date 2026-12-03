**Baseline:** Go 1.24 or later (examples tested with Go 1.27). **Prerequisites:** "Goroutines and channels". The routing patterns here need `go 1.22` or later in `go.mod`.

## What you will learn
You will build a JSON HTTP service with the standard library, set server timeouts, and test handlers without a network port.

## Handlers and routing
The standard `net/http` package is production-grade. The server runs each request on its own goroutine, so handlers must be safe to run at the same time. A handler writes headers, then the status, then the body through `http.ResponseWriter`.

Since Go 1.22, `http.ServeMux` patterns can include a method and wildcards. `"GET /lessons/{id}"` matches GET and HEAD, and `r.PathValue("id")` returns the segment. Another method gets `405`, and an unknown path gets `404`. Routers such as chi add middleware helpers, but basic routing no longer needs one.

## JSON and timeouts
Struct tags such as `json:"id"` set field names in the JSON. Set `Content-Type` before writing the body. `http.ListenAndServe` alone sets no timeouts, so a slow client can hold a connection open. Use an `http.Server` with at least `ReadHeaderTimeout`. Shutdown and logging are covered in "Production Go: context, shutdown and profiling".

## Worked example
Run `go mod init example.com/lessons`, then save `main.go`:

```go
package main

import (
	"encoding/json"
	"log"
	"net/http"
	"time"
)

type lesson struct {
	ID    string `json:"id"`
	Title string `json:"title"`
}

func getLesson(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(lesson{ID: id, Title: "Lesson " + id})
}

func newMux() *http.ServeMux {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /lessons/{id}", getLesson)
	return mux
}

func main() {
	srv := &http.Server{
		Addr:              ":8080",
		Handler:           newMux(),
		ReadHeaderTimeout: 5 * time.Second,
		WriteTimeout:      10 * time.Second,
	}
	log.Fatal(srv.ListenAndServe())
}
```

Save `main_test.go`:

```go
package main

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestGetLesson(t *testing.T) {
	cases := []struct {
		method, path string
		want         int
	}{
		{"GET", "/lessons/42", http.StatusOK},
		{"POST", "/lessons/42", http.StatusMethodNotAllowed},
		{"GET", "/nope", http.StatusNotFound},
	}
	for _, c := range cases {
		rec := httptest.NewRecorder()
		newMux().ServeHTTP(rec, httptest.NewRequest(c.method, c.path, nil))
		if rec.Code != c.want {
			t.Errorf("%s %s = %d, want %d", c.method, c.path, rec.Code, c.want)
		}
	}
}
```

`httptest.NewRecorder` captures the response in memory, so the test drives the server's mux without a port. Run `go test ./...`, which prints `ok` and the package, then `go run .`. In a second terminal:

```bash
curl http://localhost:8080/lessons/42
curl -i -X POST http://localhost:8080/lessons/42
```

Expected output (first line of the second response):

```text
{"id":"42","title":"Lesson 42"}
HTTP/1.1 405 Method Not Allowed
```

## Practice and self-review
- Add `GET /lessons` returning two lessons, with a test case.
- Return `400` when `id` is not a number.
- Why does a handler that writes a shared map need a `sync.Mutex`?

## References
- [Package net/http](https://pkg.go.dev/net/http)
- [Routing enhancements](https://go.dev/blog/routing-enhancements)
