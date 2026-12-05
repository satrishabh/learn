**Baseline:** Go 1.27 (checked with go1.27.4). **Prerequisites:** step 6 (goroutines and channels).

Channels coordinate goroutines, but most shared state in real services is protected with the `sync` package, and
every request-scoped goroutine should listen to a `context`. Senior interviews expect both.

## Data races and the memory model

A **data race** is two goroutines accessing the same memory at the same time, where at least one access is a write
and nothing orders them. A racy program can lose updates, read torn values, or crash. The Go memory model
guarantees that a program **without** data races behaves as if its goroutines ran one at a time, interleaved
(sequential consistency).

Order comes from synchronisation: a send on a channel happens before the matching receive completes, an `Unlock`
happens before the next `Lock`, and `wg.Wait()` returns after every `Done` it waited for. The memory model's own
advice is worth quoting: if you must read the rest of the document to understand your program, you are being too
clever.

## The race detector

`go test -race` (or `go run -race`, `go build -race`) instruments memory accesses and reports races with the stack
traces of both accesses. Know its limits:

- It finds only races that **actually happen** during the run, so it needs tests that exercise concurrent paths.
- It costs memory and time: the docs say memory may grow 5 to 10 times and run time 2 to 20 times.
- It needs cgo. If `go` reports `-race requires cgo`, enable cgo and install a C compiler (macOS doesn't need one).

Run it in CI on the test suite. A race report is a real bug, not a flaky test.

## `Mutex` and `RWMutex`

- The zero value is an unlocked mutex. Put it next to the data it guards, and write `mu.Lock()` then
  `defer mu.Unlock()`.
- **Never copy** a struct that contains a mutex after first use. Give it pointer receivers. `go vet` reports
  `passes lock by value`.
- Go mutexes are **not re-entrant**. Locking a mutex the goroutine already holds blocks forever.
- Keep critical sections short. Don't hold a lock during network calls or while sending on a channel.
- `RWMutex` lets many readers in at once. It helps only when reads clearly dominate and the critical section isn't
  tiny, so measure before switching.

## `WaitGroup`, `Once`, atomics and `sync.Map`

- `sync.WaitGroup` waits for a set of goroutines. Call `Add` **before** starting the goroutine, not inside it.
  Since Go 1.25, `wg.Go(f)` does the `Add`, the `go` and the `Done` for you.
- `sync.Once` runs a function exactly once, even when many goroutines call it. `sync.OnceFunc`, `OnceValue` and
  `OnceValues` (Go 1.21) wrap the common cases.
- `sync/atomic` types such as `atomic.Int64` and `atomic.Pointer[T]` suit counters, flags and swapping a whole
  config pointer. They don't help when an invariant covers two variables. Use a mutex for that.
- `sync.Map` is specialised. Its docs recommend it for keys written once and read many times, or for goroutines
  working on disjoint keys. Otherwise, a map with a mutex is clearer and type-safe.
- `sync.Pool` reuses temporary objects to reduce allocation. Items can be dropped at any time, so it isn't a
  connection pool or a cache.

## `context`

A `context.Context` carries a **cancellation signal**, an optional **deadline**, and request-scoped values across
API boundaries.

- Pass it as the first parameter, named `ctx`. Don't store it in a struct, and don't pass a nil context: use
  `context.TODO()` while you are still wiring it through.
- `WithCancel`, `WithTimeout` and `WithDeadline` return a child context and a `cancel` function. **Always call
  `cancel`**, usually with `defer`. Otherwise the child context stays alive until its parent is cancelled or its
  timer fires. `go vet` reports a lost cancel function.
- Cancelling a parent cancels all its children. `ctx.Err()` then returns `context.Canceled` or
  `context.DeadlineExceeded`.
- Cancellation is **cooperative**. A goroutine stops only if it checks `ctx.Done()` or passes `ctx` to calls that
  do, such as `http.NewRequestWithContext` or `db.QueryContext`.
- Use values only for request-scoped data such as a trace ID, with an unexported key type. Never pass optional
  function parameters through them.
- `WithCancelCause`, `WithoutCancel` and `AfterFunc` cover the less common cases: recording why something was
  cancelled, starting work that must outlive the request, and running clean-up on cancellation.

## `errgroup`

`golang.org/x/sync/errgroup` is the usual answer to "run these calls concurrently and fail fast". `g.Go(f)` starts
each function, and `g.Wait()` waits for all of them and returns the first non-nil error. With
`errgroup.WithContext`, the derived context is cancelled the first time a function returns an error, so the
others can stop early. `g.SetLimit(n)` bounds how many run at once. It lives in a separate module, so add it with
`go get`.

## Worked example

Save as `syncctx.go`.

```go
package main

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"sync/atomic"
	"time"
)

// SafeCounter guards a map with a mutex. Never copy it after first use.
type SafeCounter struct {
	mu     sync.Mutex
	counts map[string]int
}

func (c *SafeCounter) Inc(key string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.counts[key]++
}

var loadConfig = sync.OnceValue(func() string {
	fmt.Println("loading config once")
	return "prod"
})

// slowLookup respects cancellation: it returns as soon as ctx is done.
func slowLookup(ctx context.Context, d time.Duration) (string, error) {
	select {
	case <-time.After(d):
		return "result", nil
	case <-ctx.Done():
		return "", ctx.Err()
	}
}

func main() {
	counter := SafeCounter{counts: map[string]int{}}
	var hits atomic.Int64
	var wg sync.WaitGroup
	for range 50 {
		wg.Go(func() { // Go 1.25+: Add(1), go, and Done in one call
			for range 1000 {
				counter.Inc("page")
				hits.Add(1)
			}
		})
	}
	wg.Wait() // after Wait, every goroutine's writes are visible here
	fmt.Println(counter.counts["page"], hits.Load())

	for range 3 {
		_ = loadConfig()
	}
	fmt.Println("config:", loadConfig())

	ctx, cancel := context.WithTimeout(context.Background(), 50*time.Millisecond)
	defer cancel() // always release the context's resources
	_, err := slowLookup(ctx, 2*time.Second)
	fmt.Println(err, errors.Is(err, context.DeadlineExceeded))

	parent, cancelParent := context.WithCancel(context.Background())
	child, cancelChild := context.WithTimeout(parent, time.Hour)
	defer cancelChild()
	cancelParent() // cancelling a parent cancels every child
	<-child.Done()
	fmt.Println(child.Err())
}
```

Run `go run syncctx.go`. Expected output:

```text
50000 50000
loading config once
config: prod
context deadline exceeded true
context canceled
```

Both counters reach 50000 because the mutex and the atomic make each update safe. `loadConfig` printed its message
once despite four calls. The lookup gave up after 50 milliseconds instead of two seconds, and cancelling the parent
ended the child even though its own timeout was an hour away.

## Interview questions

These answers were run with go1.27.4.

**Q: 50 goroutines each run `n++` 1,000 times with no lock. What's the result?**
Less than 50,000, and different every time: three runs printed `49952`, `47363` and `39847`. `n++` is a read, an
add and a write, and two goroutines can read the same value and both write it back plus one. `go vet` reported
nothing, because vet doesn't find data races; run the tests with `-race`, and fix the code with a mutex or
`atomic.Int64`.

**Q: What happens when you unlock a mutex that isn't locked?**
The program stops with `fatal error: sync: unlock of unlocked mutex`. It's a fatal error, not a panic, so a
deferred `recover` didn't catch it. The usual cause is an `Unlock` on a path that never took the lock, or a
`defer mu.Unlock()` added next to an explicit `Unlock`.

**Q: What goes wrong when `wg.Add(1)` is called inside the goroutine?**
`Wait` can run before some goroutines have called `Add`, so it returns early. How early depends on scheduling: with
100 goroutines that each slept 1 ms, `Wait` returned before any of them had finished in about two runs out of three,
and on another machine runs reported 98, 93 and 97 finished. `go vet` (since Go 1.25) catches it: `WaitGroup.Add
called from inside new goroutine`. Call `Add` before `go`, or use `wg.Go`. The opposite mistake, one `Done` too
many, panics with `sync: negative WaitGroup counter`.

**Q: A value was stored with `context.WithValue(ctx, ctxKey("user"), "ana")`. Why does `ctx.Value("user")` return `nil`?**
Keys are compared with `==`, which includes the type. `ctxKey("user")` and the string `"user"` have different
types, so `ctx.Value("user")` was `<nil>` and `ctx.Value(ctxKey("user"))` was `ana`. That's the point of an
unexported key type: no other package can create the same key by accident. Expose typed accessor functions instead
of the key.

**Q: How do you record *why* a context was cancelled?**
Use `context.WithCancelCause` and pass an error to `cancel(ErrShutdown)`. `ctx.Err()` still returned `context
canceled`, so existing checks keep working, while `context.Cause(ctx)` returned `server shutting down`, and
`errors.Is` matched it. `context.WithoutCancel(ctx)` made a child that wasn't cancelled (its `Err()` was `<nil>`),
for work that must finish after the request ends.

**Q: The function passed to `sync.Once.Do` panics. Does the next `Do` retry it?**
No. `Once` counts a panic as done: the first call panicked with `init failed`, and the second returned normally
without running the function, so whatever it should have initialised stays unset. `sync.OnceFunc` behaves
differently: it re-panicked with the same value on every call. If initialisation can fail, return an error with
`sync.OnceValues` and handle it.

## Practise it

**Practice:** Write a `Cache` with `Get(ctx, key)` that loads a missing key from a slow function. It must be safe
for concurrent use, must call the loader only once for each key even when many goroutines ask at once, and must
stop waiting when `ctx` is cancelled. Test it with `go test -race`.

## References
- [The Go Memory Model](https://go.dev/ref/mem)
- [Data race detector](https://go.dev/doc/articles/race_detector)
- [Package `sync`](https://pkg.go.dev/sync) and [package `context`](https://pkg.go.dev/context)
- [Package `errgroup`](https://pkg.go.dev/golang.org/x/sync/errgroup)
