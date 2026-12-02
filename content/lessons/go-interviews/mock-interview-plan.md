**Baseline:** Go 1.27 (checked with go1.27.4). **Prerequisites:** the earlier steps in this track.

Reading answers isn't the same as giving them. This lesson is a 45-minute mock interview you can run alone or
with a friend, a way to score it, and a two-week plan.

## How to run the mock

- Set a timer and answer **aloud**. If you can, record yourself, or ask a friend to read the questions and use
  the notes below to probe.
- Don't look anything up and don't run code. When you're unsure, reason aloud and say how you'd check. That's part
  of the test.
- After each answer, score it straight away, using the rubric below.

## Part 1: values, slices and maps (10 minutes)

| Question | A strong answer mentions |
|---|---|
| Does Go pass slices by reference? | Everything is copied; the slice header is copied, the backing array is shared; `append` in a callee isn't seen by the caller |
| Two `append` calls on the same slice return equal slices. Why? | Spare capacity; both write the same slot; full slice expression or `slices.Clone` |
| What is the difference between a nil slice and an empty slice? | Both have length 0 and work with `append`; `== nil`; JSON `null` vs `[]`; check `len` |
| Why does `for k := range m` print in a different order each run? | Order unspecified and varied on purpose; sort the keys; `slices.Sorted(maps.Keys(m))` |

## Part 2: interfaces and errors (10 minutes)

| Question | A strong answer mentions |
|---|---|
| My function returned a nil pointer as an `error`, but `err != nil`. Why? | Interface is a (type, value) pair; typed nil; return literal `nil`; FAQ pitfall |
| Why doesn't `Circle` satisfy `Shape` when `*Circle` does? | Method sets; pointer receivers belong to `*T` only; copying in interfaces |
| `errors.Is` or `==`? `errors.As` or a type assertion? | Wrapping with `%w`; walking the chain; sentinel vs typed errors; `errors.AsType` since 1.26 |
| When is `panic` acceptable? | Programmer errors and broken invariants; `recover` only in a deferred call in the same goroutine; fatal errors can't be recovered |

## Part 3: concurrency (15 minutes)

| Question | A strong answer mentions |
|---|---|
| What happens on send, receive and close for nil, open and closed channels? | The full table; panics on send to closed and double close; receive returns zero and `ok == false` |
| How can a goroutine leak, and how do you find it? | Blocked send or receive with no partner; `done` or `ctx.Done()` in `select`; buffered result channel; goroutine profile; `goroutineleak` profile in 1.27 |
| Is a map safe for concurrent use? | Concurrent writes are a race; `fatal error: concurrent map writes`; mutex; when `sync.Map` fits; `-race` |
| How does `context` cancellation work? | Tree of contexts; always call `cancel`; cooperative checks of `ctx.Done()`; `Canceled` vs `DeadlineExceeded`; `errgroup.WithContext` |

## Part 4: runtime and a scenario (10 minutes)

| Question | A strong answer mentions |
|---|---|
| What are G, M and P? | Goroutines, OS threads, processors with run queues; `GOMAXPROCS`; work stealing; syscall hand-off; container-aware since 1.25 |
| What do `GOGC` and `GOMEMLIMIT` do? | Heap growth target vs soft limit; trade memory for CPU; set the limit below the container's; allocate less first |
| Memory keeps growing in production. Walk me through it. | Heap profile `inuse_space` over time; goroutine count; retained sub-slices and unbounded maps; leaked goroutines; fix and verify with a benchmark or load test |

## Score each answer

| Score | Meaning |
|---|---|
| 0 | Wrong, or no answer |
| 1 | A correct definition, but no example and no trade-off |
| 2 | Correct, with an example or the mechanism behind it |
| 3 | Correct, with the mechanism, a trade-off or trap, and when you'd use it |

Fifteen questions give a maximum of 45. The total matters less than the pattern: a run of 1s in one part tells you
what to study next. Your self-score isn't an interview result. It's a way to choose what to practise.

## A two-week plan

Each day takes about an hour: read one lesson, run its worked example, and answer its practice question aloud.

| Day | Study | Practise |
|---|---|---|
| 1 | How Go interviews work (step 1) | Record three answers using the four moves |
| 2 | Values, pointers, structs and strings (step 2) | Predict the worked example's output line by line |
| 3 | Slices and maps (step 3) | Practice exercise: the slice that changed behind your back |
| 4 | Interfaces, method sets and generics (step 4) | Practice exercise: the nil error that wasn't nil |
| 5 | Errors, defer, panic and recover (step 5) | Practice exercise: design errors for a repository |
| 6 | Goroutines and channels (step 6) | Practice exercise: fix a goroutine leak |
| 7 | Rest, or redo the weakest day so far | Mock interview Parts 1 and 2 |
| 8 | Coding rounds in Go (step 7) | Two Coding Interviews exercises, solved in Go |
| 9 | The `sync` package, `context` and the race detector (step 8) | Practice exercise: a concurrent cache |
| 10 | Scheduler, garbage collector and profiling (step 9) | Benchmark and profile one function with `-benchmem` and `pprof` |
| 11 | Concurrency review | The Go topic's worker pool exercise, with cancellation |
| 12 | Coding under time | One timed problem in Go, then review it against the step 7 trap list |
| 13 | Weakest part of your day 7 mock | Rewrite your three lowest-scoring answers |
| 14 | The full mock interview | Compare your scores with day 7, and choose next week's focus |

## Practise it

**Practice:** Run the full mock interview now, before you study, and keep your scores. Run it again on day 14.
Pick the three lowest-scoring questions and write one improved answer for each.

## References
- [Go standard library documentation](https://pkg.go.dev/std)
- [The Go Programming Language Specification](https://go.dev/ref/spec)
- [Effective Go](https://go.dev/doc/effective_go)
