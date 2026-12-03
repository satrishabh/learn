**Baseline:** Go 1.24 or later (examples tested with Go 1.27). **Prerequisites:** "Structs, interfaces and errors".

## What you will learn
You will start goroutines, collect results through a channel, wait with `sync.WaitGroup`, and stop slow work with `context.Context`.

## Goroutines and channels
The `go` keyword starts a goroutine: a function that runs concurrently with the rest of the program. Goroutines are cheap, because the runtime schedules many of them on a few OS threads. The program exits when `main` returns, so you must wait for them.

A channel is a typed pipe between goroutines. On an unbuffered channel a send waits for a receiver, so the hand-off also synchronises them. The sender closes a channel to say no more values will come, and `for r := range ch` ends after the close. Prefer sending results to one owner over sharing a map. When you must share memory, use `sync.Mutex`, and find data races with `go test -race`.

## Waiting and cancelling
`sync.WaitGroup` counts goroutines: `Add(1)` before starting one, `Done()` when it finishes, `Wait()` to block until all are done. Since Go 1.25, `wg.Go(f)` does the `Add` and `Done` for you; the example uses the explicit form, which works on every version. Closing the results channel from a separate goroutine after `Wait` lets the receiving loop end.

`context.WithTimeout` returns a context that is cancelled after a duration; always `defer cancel()`. Slow work uses `select` to take whichever comes first: its result or `ctx.Done()`. Pass the context as the first argument of functions that do I/O.

## Worked example
In a new module, save as `main.go`:

```go
package main

import (
	"context"
	"fmt"
	"sync"
	"time"
)

func square(ctx context.Context, n int) (int, error) {
	select {
	case <-time.After(time.Duration(n) * 100 * time.Millisecond): // simulated work
		return n * n, nil
	case <-ctx.Done():
		return 0, ctx.Err()
	}
}

func main() {
	ctx, cancel := context.WithTimeout(context.Background(), 450*time.Millisecond)
	defer cancel()

	type result struct {
		n, sq int
		err   error
	}
	results := make(chan result)
	var wg sync.WaitGroup

	for i := 1; i <= 6; i++ {
		wg.Add(1)
		go func(n int) {
			defer wg.Done()
			sq, err := square(ctx, n)
			results <- result{n, sq, err}
		}(i)
	}
	go func() { wg.Wait(); close(results) }()

	done, total := 0, 0
	for r := range results {
		if r.err != nil {
			continue
		}
		done++
		total += r.sq
	}
	fmt.Printf("finished %d of 6, sum of squares %d\n", done, total)
	fmt.Println("context:", ctx.Err())
}
```

Run `go run .`. Expected output:

```text
finished 4 of 6, sum of squares 30
context: context deadline exceeded
```

Task `n` takes `n` times 100 ms. Tasks 1 to 4 beat the 450 ms deadline (1 + 4 + 9 + 16 = 30); 5 and 6 see `ctx.Done()` first. Results arrive in a different order each run, but the totals stay the same.

## Practice and self-review
- Remove the goroutine that calls `wg.Wait()` and `close`. What does the runtime report?
- Make `results` buffered with size 6. Must you still close it?
- Add an unprotected shared counter and run `go run -race .` (this needs cgo).

## References
- [Tour of Go: concurrency](https://go.dev/tour/concurrency/1)
- [Package context](https://pkg.go.dev/context)
