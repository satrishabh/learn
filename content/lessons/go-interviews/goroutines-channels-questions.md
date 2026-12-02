**Baseline:** Go 1.27 (checked with go1.27.4). **Prerequisites:** the Go topic's concurrency lesson.

Concurrency is where Go interviews get hard. Most questions come down to two things: **who owns each channel**,
and **how every goroutine stops**.

## Goroutines

A goroutine is a function running concurrently with the rest of the program. The runtime schedules goroutines
onto OS threads (step 9), and each one starts with a small stack that grows as needed, so a program can run many
thousands of them.

- `go f(x)` evaluates `f` and `x` straight away, then runs the call in a new goroutine.
- When `main` returns, the program exits. It doesn't wait for other goroutines.
- A goroutine has no handle and can't be killed from outside. It stops only when its function returns, so design
  the way it stops before you start it.

## Unbuffered and buffered channels

- An **unbuffered** channel (`make(chan int)`) hands a value over directly. The send blocks until a receiver takes
  it, so both goroutines meet at that point. That makes it a synchronisation tool as well as a pipe.
- A **buffered** channel (`make(chan int, 3)`) lets sends proceed until the buffer is full, and receives proceed
  until it is empty. Use a buffer to absorb bursts or to bound work, as with a semaphore. Don't add one to "fix" a
  deadlock: it usually hides the bug until the buffer fills.

## What each operation does

| Operation | nil channel | Open channel | Closed channel |
|---|---|---|---|
| Send `ch <- v` | Blocks forever | Blocks until there's a receiver or buffer space | **Panics**: `send on closed channel` |
| Receive `<-ch` | Blocks forever | Blocks until there's a value | Returns buffered values, then the zero value with `ok == false` |
| `close(ch)` | **Panics** | Succeeds | **Panics**: `close of closed channel` |

Know this table by heart. Most channel questions are a row of it.

## Closing rules

- **Only the sender closes**, and only to say "no more values are coming". Receivers never close.
- Closing is a **broadcast**: every receiver, now and later, sees it. That's why `done` channels work.
- `for v := range ch` ends when the channel is closed and drained.
- With **several senders**, no single sender knows when to close. Use a `sync.WaitGroup` and one extra goroutine
  that waits, then closes, as the worked example does.
- You don't have to close a channel for it to be garbage collected. Close it only when a receiver needs to know.

## `select`

`select` waits on several channel operations and runs one that is ready. If several are ready, it picks one **at
random**, so don't rely on case order for priority.

- A `default` case makes `select` non-blocking.
- A case on a **nil channel** is never ready. Setting a channel variable to nil disables its case, which is useful
  when merging channels that close at different times.
- `case <-ctx.Done():` or `case <-time.After(d):` adds cancellation or a timeout.

## Deadlocks and leaks

If **every** goroutine is blocked, the runtime stops the program with
`fatal error: all goroutines are asleep - deadlock!`. That check only catches total deadlock. If some goroutines
are still running, such as an HTTP server's, the blocked ones just sit there forever. That is a **goroutine
leak**: memory and anything the goroutine holds are never released.

The most common leak: start N goroutines that send results on an unbuffered channel, then return early on the
first error. The other senders block forever. Fixes:

- give the channel a buffer of N, so every send can complete;
- or have each sender `select` on its send and on `ctx.Done()`, and cancel the context when you return.

To find leaks, watch the goroutine count over time and read the goroutine profile (`/debug/pprof/goroutine`).
Since Go 1.27, the `goroutineleak` profile (`/debug/pprof/goroutineleak`) reports goroutines blocked on a channel
or lock that no runnable goroutine can reach any more, so they can never wake up.

## Channels or a mutex?

"Don't communicate by sharing memory; share memory by communicating" is a Go proverb, not a rule. Use channels to
**pass ownership** of data and to coordinate stages. Use a mutex to **protect shared state**, such as a cache or a
counter (step 8). A struct guarded by a mutex is often simpler than a goroutine that owns it.

## Worked example

Save as `channels.go`. It builds a pipeline that stops cleanly when the consumer stops early.

```go
package main

import (
	"fmt"
	"slices"
	"sync"
)

// generate sends 1..n and closes the channel. Only the sender closes.
func generate(done <-chan struct{}, n int) <-chan int {
	out := make(chan int)
	go func() {
		defer close(out)
		for i := 1; i <= n; i++ {
			select {
			case out <- i:
			case <-done: // the consumer gave up: stop instead of blocking forever
				return
			}
		}
	}()
	return out
}

// square fans out to several workers and merges their results.
func square(done <-chan struct{}, in <-chan int, workers int) <-chan int {
	out := make(chan int)
	var wg sync.WaitGroup
	for range workers {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for v := range in {
				select {
				case out <- v * v:
				case <-done:
					return
				}
			}
		}()
	}
	go func() { // close out only after every worker has stopped sending
		wg.Wait()
		close(out)
	}()
	return out
}

func main() {
	// A buffered channel accepts sends until it is full, without a receiver.
	buf := make(chan string, 2)
	buf <- "a"
	buf <- "b"
	fmt.Println(len(buf), cap(buf))
	close(buf)
	for s := range buf { // a closed channel still delivers buffered values
		fmt.Print(s, " ")
	}
	v, ok := <-buf // then it returns the zero value and ok == false
	fmt.Printf("%q %v\n", v, ok)

	// Pipeline: results arrive in any order, so sort before printing.
	done := make(chan struct{})
	var squares []int
	for sq := range square(done, generate(done, 6), 3) {
		squares = append(squares, sq)
	}
	close(done)
	slices.Sort(squares)
	fmt.Println(squares)

	// Stopping early: closing done releases every blocked goroutine.
	done2 := make(chan struct{})
	first := <-generate(done2, 1_000_000)
	close(done2)
	fmt.Println("first value", first)

	// select with default never blocks; a nil channel is never ready.
	var never chan int
	select {
	case x := <-never:
		fmt.Println("impossible", x)
	default:
		fmt.Println("nothing ready")
	}
}
```

Run `go run channels.go`. Expected output:

```text
2 2
a b "" false
[1 4 9 16 25 36]
first value 1
nothing ready
```

The three workers can finish in a different order on each run, so the program sorts the squares before printing.
In the early-stop case, nobody receives the generator's second value, so without `done2` it would block forever.
Closing `done2` lets its `select` return, so the goroutine exits instead of leaking.

## Practise it

**Practice:** Write `firstResponse(ctx, urls)` that queries several mirrors concurrently and returns the first
successful body. Show the leak in a naive version, then fix it two ways: a buffered channel, and cancellation with
`context`. Explain which goroutines are still running when your function returns.

## References
- [Go concurrency patterns: pipelines and cancellation](https://go.dev/blog/pipelines)
- [The Go Memory Model](https://go.dev/ref/mem)
- [Effective Go: concurrency](https://go.dev/doc/effective_go)
- [Go 1.27 release notes: goroutine leak profile](https://go.dev/doc/go1.27)
