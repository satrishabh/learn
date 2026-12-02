**Baseline:** Go 1.27 (checked with go1.27.4). **Who this is for:** developers preparing for a Go backend or
platform interview at junior to senior level.

## What a Go interview checks

Most Go interview loops combine some of these rounds:

| Round | What it tests | Lessons in this track |
|---|---|---|
| Screening call | Values and pointers, slices, maps, interfaces, errors | Steps 2 to 5 |
| Coding round | Solving a problem in clean, correct, idiomatic Go under time pressure | Step 7, and the Coding Interviews track |
| Concurrency round | Goroutines, channels, `sync`, `context`, races and leaks | Steps 6 and 8 |
| Go deep dive | The scheduler, garbage collector, escape analysis, profiling | Step 9 |
| Senior scenarios | Debugging a slow or leaking service and defending design trade-offs | Steps 8, 9 and 10 |

Go is a small language, so interviewers go deep quickly. They rarely ask you to recite a definition. They ask
what a short program prints, why a goroutine never finishes, or why an error that looks nil is not. They want to
see that you understand **how Go behaves**, so that you can predict code you have not seen before.

## Know which Go you are talking about

Go ships two major releases a year, in February and August. Each release is supported until two newer major
releases exist, so while Go 1.27 is the newest release, Go 1.27 and Go 1.26 get security fixes. Many teams still run older versions, so say which
version a detail depends on.

| Release | Changes interviewers still ask about |
|---|---|
| 1.18 | Generics: type parameters and constraints |
| 1.21 | `min`, `max` and `clear` built-ins; the `slices`, `maps` and `cmp` packages; `log/slog` |
| 1.22 | Each loop iteration gets its own variable; `for i := range 10` |
| 1.23 | Range-over-function iterators (the `iter` package) |
| 1.24 | Maps reimplemented as Swiss Tables; `testing.B.Loop`; generic type aliases |
| 1.25 | Container-aware `GOMAXPROCS` on Linux; `sync.WaitGroup.Go`; the `testing/synctest` package |
| 1.26 | `new(expr)`; the Green Tea garbage collector on by default; `errors.AsType` |
| 1.27 | Methods can declare their own type parameters; the `goroutineleak` profile |

Some behaviour depends on the `go` line in `go.mod`, not only on the toolchain. The per-iteration loop variable is
the best-known case: a module that says `go 1.21` keeps the old shared-variable behaviour even when built with
Go 1.27. Saying "it depends on the module's `go` directive" is a strong, precise answer.

## A structure for every answer

Use four short moves, and stop when the question is answered:

1. **Define it in one sentence.** Say what the thing is or does.
2. **Show it.** Give a tiny example, a line of code, or a diagram you would draw.
3. **Give the trade-off or trap.** When would you not use it? What goes wrong?
4. **Connect it to experience.** Mention a real bug, a measurement or a design choice, if you have one. If you
   don't, describe how you would verify it.

### Weak and strong answers to the same question

**Question:** "Is a Go map safe to use from several goroutines?"

**Weak:** "No, you need a mutex."

**Strong:** "Concurrent reads are fine, but a write at the same time as any other read or write is a data race.
The runtime usually detects it and stops the whole program with `fatal error: concurrent map writes`, and
`recover` can't catch that. The usual fix is a struct that holds the map and a `sync.Mutex`, or an `RWMutex` when
reads dominate. `sync.Map` is specialised: its docs recommend it for keys written once and read many times, or for
goroutines working on disjoint sets of keys. In one service a cache crashed under load, and `go test -race` found
the unguarded write in a few seconds."

The strong answer is longer, but every sentence carries a fact, a reason or evidence.

## What interviewers listen for in Go answers

- **Idiom.** Errors returned as values and checked straight away. Small interfaces defined where they're used.
  Zero values that are ready to use. Code that `gofmt` would leave alone.
- **Ownership.** Who closes this channel? Who cancels this context? Which goroutine owns this map? A good Go
  answer names an owner for every shared thing.
- **Precision about copying.** Go passes everything by value. Being clear about what gets copied (a struct, a
  slice header, a pointer, an interface pair) answers half of the screening questions.
- **Tools.** `go vet`, the race detector, `pprof` and benchmarks. Saying how you would check a claim is as
  valuable as the claim.

## When you don't know

Say what you do know, reason from it, and say how you would check. For example: "I haven't used `sync.Cond`
directly. It sits in `sync`, so I'd expect a lock-based wait and signal primitive, and I'd reach for a channel
first. I'd check the package docs for whether `Wait` must be called in a loop." Interviewers reward honest
reasoning far more than a confident guess that turns out wrong.

## Practise it

**Practice:** Answer these three questions aloud, using the four moves, in under two minutes each. Record
yourself and check that each answer has a definition, an example and a trade-off.

1. What is the difference between a nil slice and an empty slice?
2. When would you use a pointer receiver instead of a value receiver?
3. What happens when you send on a closed channel, and how do you avoid it?

## References
- [Go release history and support policy](https://go.dev/doc/devel/release)
- [Go 1.27 release notes](https://go.dev/doc/go1.27)
- [Effective Go](https://go.dev/doc/effective_go)
- [Go Code Review Comments](https://go.dev/wiki/CodeReviewComments)
