**Baseline:** Go 1.27 (checked with go1.27.4 on windows/amd64). **Prerequisites:** steps 6 and 8.

Deep-dive rounds ask how Go runs your code: how goroutines reach a CPU, when memory is freed, and how you would
find out why a service is slow. Answer with the mechanism, then the tool you would use to check.

## The scheduler: G, M and P

- **G** is a goroutine: a stack, an instruction pointer and some state.
- **M** is an OS thread (a "machine") that executes Go code.
- **P** is a processor: the resources an M needs to run Go code, including a local run queue of Gs. There are
  `GOMAXPROCS` Ps, so at most `GOMAXPROCS` goroutines run Go code at the same moment.

An M must hold a P to run Gs. When a P's queue is empty, it takes work from the global queue or **steals** half of
another P's queue. When a goroutine blocks in a system call, its M blocks with it, and the P is handed to another M
so other goroutines keep running. Goroutines waiting on network I/O are parked by the **netpoller** and use no
thread at all. Since Go 1.14, goroutines can also be **preempted asynchronously**, so a tight loop can't hog a P.

`GOMAXPROCS` defaults to the number of logical CPUs. Since Go 1.25 on Linux, it also respects the container's
CPU limit (the cgroup bandwidth limit, such as a Kubernetes CPU limit, not the CPU request). On every system, the
runtime now also updates it when the CPU count or limit changes. Setting `GOMAXPROCS` yourself turns both off.

## The garbage collector

- Go's GC is a **concurrent mark-sweep** collector. It is **non-moving** and not generational. Most of its work
  runs alongside your goroutines, with short stop-the-world phases.
- **`GOGC`** (default 100) sets how much the heap may grow before the next cycle: with 100, it targets about
  twice the live heap. Higher values mean fewer GC cycles and more memory. `GOGC=off` turns the GC off, unless a
  memory limit is set.
- **`GOMEMLIMIT`** (Go 1.19) is a **soft** memory limit. As the total approaches it, the GC runs more often. It
  suits containers: set it a little below the container's memory limit. Setting it too low can make the program
  spend most of its time collecting.
- Since Go 1.26, the **Green Tea** collector is on by default. It changes how small objects are marked and
  scanned, for lower GC overhead. The tuning knobs are unchanged.
- The cheapest GC work is the allocation you never make. Reduce allocations before you tune `GOGC`.

## Escape analysis

The compiler decides whether each value lives on the goroutine's **stack** (free when the function returns) or the
**heap** (managed by the GC). Common reasons a value goes to the heap:

- its address is returned, or stored somewhere that outlives the function;
- it is captured by a closure that outlives the call;
- it is converted to an interface and passed somewhere the compiler can't follow, such as `fmt.Println`;
- it is too large for the stack, or its size isn't known at compile time.

See the decisions with `go build -gcflags=-m`. It prints lines such as `moved to heap: x` and
`&point{...} escapes to heap`. Escape analysis is an implementation detail and changes between releases, so
measure rather than memorise.

## Profiling with `pprof`

- **CPU profile:** where time goes. `go test -cpuprofile cpu.out`, or `/debug/pprof/profile` from
  `net/http/pprof`.
- **Heap profile:** `inuse_space` shows what is live now (for leaks), `alloc_space` shows everything allocated
  (for GC pressure).
- **Goroutine profile:** stacks of every goroutine, grouped. The first thing to read when goroutine counts climb.
- **Block and mutex profiles:** where goroutines wait. Enable them with `runtime.SetBlockProfileRate` and
  `runtime.SetMutexProfileFraction`.
- **Execution trace** (`go tool trace`): scheduler latency, GC pauses and what each P was doing.

Open a profile with `go tool pprof -http=localhost:8080 cpu.out` and read the flame graph and `top`. Only expose
`/debug/pprof` on an internal port: profiles reveal a lot about the service.

**Profile-guided optimisation (PGO):** since Go 1.21, `go build` uses a CPU profile named `default.pgo` in the main
package's directory to guide inlining and other optimisations.

## Benchmarks

A benchmark is a function `BenchmarkParse(b *testing.B)` in a `_test.go` file. Since Go 1.24, its body is
`for b.Loop() { Parse(input) }`. Older code loops `for range b.N` and calls `b.ResetTimer()` after expensive
setup.

- `b.Loop` runs the benchmark function once per `-count`, so setup before the loop runs once, and it stops the
  compiler from optimising the call away.
- Run `go test -bench=Parse -benchmem -count=10`. `-benchmem` adds bytes and allocations per operation.
- Compare before and after with `benchstat` (from `golang.org/x/perf`), which tells you whether a difference is
  larger than the noise.

## Worked example

Save as `allocs.go`. It counts heap allocations per call with `testing.AllocsPerRun`.

```go
package main

import (
	"fmt"
	"strings"
	"testing"
)

type point struct{ x, y int }

var (
	sinkPoint  *point
	sinkValue  point
	sinkInts   []int
	sinkString string
)

//go:noinline
func newPointer() *point { return &point{1, 2} } // p outlives the call: heap

//go:noinline
func newValue() point { return point{1, 2} } // copied to the caller: no heap

func appendGrowing(n int) []int {
	var s []int
	for i := range n {
		s = append(s, i) // reallocates each time capacity runs out
	}
	return s
}

func appendPrealloc(n int) []int {
	s := make([]int, 0, n) // one allocation of the right size
	for i := range n {
		s = append(s, i)
	}
	return s
}

func concatPlus(parts []string) string {
	out := ""
	for _, p := range parts {
		out += p // a new string every time
	}
	return out
}

func concatBuilder(parts []string) string {
	var b strings.Builder
	size := 0
	for _, p := range parts {
		size += len(p)
	}
	b.Grow(size)
	for _, p := range parts {
		b.WriteString(p)
	}
	return b.String()
}

func main() {
	parts := strings.Split(strings.Repeat("ab,", 100), ",")
	report := func(name string, f func()) {
		fmt.Printf("%-16s %4.0f allocs/op\n", name, testing.AllocsPerRun(100, f))
	}
	report("pointer", func() { sinkPoint = newPointer() })
	report("value", func() { sinkValue = newValue() })
	report("append growing", func() { sinkInts = appendGrowing(1000) })
	report("append prealloc", func() { sinkInts = appendPrealloc(1000) })
	report("string +=", func() { sinkString = concatPlus(parts) })
	report("strings.Builder", func() { sinkString = concatBuilder(parts) })
}
```

Run `go run allocs.go`. Expected output with go1.27.4:

```text
pointer             1 allocs/op
value               0 allocs/op
append growing      9 allocs/op
append prealloc     1 allocs/op
string +=          99 allocs/op
strings.Builder     1 allocs/op
```

Returning `&point{}` forces a heap allocation; returning the struct by value doesn't. Growing a slice reallocates
several times, while `make` with the final capacity allocates once. `+=` allocates a new string for almost every
part. The exact numbers depend on the Go version and the compiler's choices, which is why you measure them.

## Interview questions

These answers were run with go1.27.4 on windows/amd64, with 12 logical CPUs.

**Q: What do `GOGC` and `GOMEMLIMIT` change in practice?**
A program that allocated 200,000 buffers of 4 KiB, keeping about 4 MiB live, ran 140 GC cycles with the default
`GOGC=100`, and the heap took 79 MiB from the OS. `GOGC=400` ran 45 cycles and took 143 MiB. `GOGC=off` ran none
and took 783 MiB. `GOGC=off GOMEMLIMIT=64MiB` ran only 14 cycles and stayed at 59 MiB: the GC ran only as the limit
came near. You trade CPU for memory; measure both before you change them.

**Q: How do you watch the GC without a profiler?**
Run with `GODEBUG=gctrace=1`. Each cycle prints a line such as `gc 1 @0.001s 2%: ... 3->4->0 MB, 4 MB goal, 0 MB
stacks, 0 MB globals, 12 P`: the cycle number, the time since start, the share of CPU spent in GC so far, the heap
size at the start and end of the cycle and the live heap after it, the next target, and the number of Ps. A
percentage that keeps rising, or a live heap that only grows, is where to start.

**Q: Does looking up `m[string(b)]` with a `[]byte` key allocate?**
No: the compiler recognises the conversion inside a map index and doesn't copy, so it measured `0` allocations with
a 36-byte key. Converting first, `k := string(b); m[k]`, also measured `0` when `k` was used only as the key, but
`1` as soon as `k` was used for anything else, such as `len(k)` or storing it. The same optimisation applies to
comparisons such as `string(b) == "x"` and to `for range []byte(s)`, so you rarely need `unsafe` to avoid these
copies.

**Q: Does storing an `int` in an `any` allocate?**
Sometimes. With values known only at run time, `any(7)` measured `0` allocations, `any(70000)` measured `1`, and a
one-byte string measured `1`. The runtime keeps a table of the values 0 to 255 (`staticuint64s` in the runtime
source) and points the interface at it; bigger values are copied to the heap. Beware a measurement where the value
is a constant: the compiler can then avoid the allocation entirely, which hides the cost you meant to measure.

**Q: Can a goroutine in a tight loop with no function calls block the others?**
Not since Go 1.14. With `GOMAXPROCS(1)` and a goroutine spinning in `for {}`, `main` still woke from a 10 ms sleep
and printed, because the runtime preempts the loop asynchronously. With `GODEBUG=asyncpreemptoff=1`, the same
program never printed and was killed by a 5-second timeout. That's why old advice to add `runtime.Gosched()` to
hot loops is no longer needed.

**Q: Is `runtime.NumGoroutine` or a heap profile the better first check for a memory leak?**
Check both, because they point at different leaks. Leaked goroutines show as a goroutine count that keeps rising,
and each one holds at least its stack (8 KiB each on this machine, see step 6) plus everything it references. A
growing cache shows in the heap profile's `inuse_space` instead. Comparing two profiles taken minutes apart with
`go tool pprof -diff_base old.pb.gz new.pb.gz` shows what changed between them.

## Practise it

**Practice:** Take a function from your own code that builds a response. Write a benchmark with `b.Loop` and
`-benchmem`, take a CPU and memory profile, and remove the largest source of allocations. Report the before and
after numbers with `benchstat`.

## References
- [A guide to the Go garbage collector](https://go.dev/doc/gc-guide)
- [Diagnostics: profiling, tracing and debugging](https://go.dev/doc/diagnostics)
- [Package `runtime/pprof`](https://pkg.go.dev/runtime/pprof) and [package `testing`](https://pkg.go.dev/testing)
- [Profile-guided optimisation](https://go.dev/doc/pgo)
