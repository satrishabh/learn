**Baseline:** Go 1.24 or later (examples tested with Go 1.27). **Prerequisites:** "HTTP services in Go", and
`go test` with a simple table test.

## What you will learn
You will write generic functions with type parameters and constraints, and decide when an interface is the better
tool. Then you will test them four ways: table-driven subtests, a runnable example, a fuzz test and a benchmark.

## Type parameters and constraints
A generic function declares type parameters in square brackets. Each one has a **constraint**: an interface that
says which types are allowed and what you may do with them.

- `any` allows every type, but you can only assign, pass and return such values.
- `comparable` allows `==` and `!=`, so it is the constraint for map keys.
- `cmp.Ordered` allows `<` and `>`. `slices.Sort` and `slices.Max` use it.
- A **union** such as `~int | ~float64` allows `+`. The `~` means "any type whose underlying type is `int`", so a
  named type like `type Minutes int` also fits. Without `~`, only `int` itself does.

The caller rarely writes type arguments. Go infers `Sum[Lesson, Minutes]` from the arguments.

**When to use which.** Use a type parameter when the algorithm is the same for every type, as in `GroupBy`,
`Sum` or a typed cache. Use an interface when the *behaviour* differs per type, as with `io.Reader` or a
`Store`. Before writing a helper, check the standard library: `slices`, `maps` and `cmp` already cover sorting,
searching, cloning and comparing.

## Table-driven tests and examples
A table lists inputs and expected results. `t.Run` turns each row into a named **subtest**, so a failure names
the case, and `go test -run 'TestSlug/empty'` reruns just that row. Use `t.Errorf` to report and carry on, and
`t.Fatalf` when the test cannot go on. Mark helper functions with `t.Helper()` so failures point at the caller.

Since Go 1.22 each loop iteration has its own variable. So subtests that call `t.Parallel()` no longer need the
old `c := c` copy.

An `Example` function with an `// Output:` comment is documentation that `go test` checks. If the printed text
changes, the example fails. Map iteration order is random, so sort keys before printing them.

## Fuzzing and benchmarks
A **fuzz test** checks a property for inputs you didn't think of. `f.Add` gives seed inputs. Plain `go test` runs
only the seeds, as ordinary subtests. `go test -fuzz=FuzzSlug` then generates new inputs until you stop it or
`-fuzztime` runs out. A failing input is saved under `testdata/fuzz/FuzzSlug/` and becomes a permanent
regression test, so commit it. Good properties are "never panics", "round-trips" and "applying it twice changes
nothing".

A **benchmark** measures one operation. Since Go 1.24, write the loop as `for b.Loop() { ... }`. Setup before
the loop is not timed, and the compiler won't optimise away the calls inside it. Older code uses
`for i := 0; i < b.N; i++`. `-benchmem` adds bytes and allocations per operation, which often matter more than
nanoseconds. Single runs are noisy, so compare versions with `-count=10` and the `benchstat` tool.

## Worked example
Create a module with `go mod init example.com/catalog`, then save this as `catalog_test.go`. The code under test
sits at the top so that you can paste one file.

```go
package catalog

import (
	"fmt"
	"maps"
	"regexp"
	"slices"
	"strings"
	"testing"
)

// ---- code under test (in a real package, this goes in catalog.go) ----

// Number allows any type whose underlying type is int or float64.
type Number interface {
	~int | ~float64
}

// Sum adds up value(item) for every item.
func Sum[T any, N Number](items []T, value func(T) N) N {
	var total N
	for _, item := range items {
		total += value(item)
	}
	return total
}

// GroupBy puts items into buckets keyed by key(item), keeping their order.
func GroupBy[T any, K comparable](items []T, key func(T) K) map[K][]T {
	groups := make(map[K][]T)
	for _, item := range items {
		k := key(item)
		groups[k] = append(groups[k], item)
	}
	return groups
}

var nonAlnum = regexp.MustCompile(`[^a-z0-9]+`)

// Slug turns a title into a URL path segment.
func Slug(title string) string {
	s := nonAlnum.ReplaceAllString(strings.ToLower(title), "-")
	return strings.Trim(s, "-")
}

type Minutes int // a named type: ~int lets it satisfy Number

type Lesson struct {
	Title  string
	Topic  string
	Length Minutes
}

var lessons = []Lesson{
	{"Go basics", "golang", 20},
	{"Goroutines", "golang", 35},
	{"The event loop", "nodejs", 25},
}

// ---- tests ----

func TestSlug(t *testing.T) {
	cases := []struct {
		name, in, want string
	}{
		{"spaces", "Hello World", "hello-world"},
		{"repeated separators", "Go  --  Lang", "go-lang"},
		{"edges trimmed", "  (Generics!) ", "generics"},
		{"empty", "", ""},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			if got := Slug(c.in); got != c.want {
				t.Errorf("Slug(%q) = %q, want %q", c.in, got, c.want)
			}
		})
	}
}

func TestSum(t *testing.T) {
	got := Sum(lessons, func(l Lesson) Minutes { return l.Length })
	if got != 80 {
		t.Fatalf("Sum = %d, want 80", got)
	}
}

func FuzzSlug(f *testing.F) {
	f.Add("Hello World")
	f.Add("  --  ")
	f.Fuzz(func(t *testing.T, in string) {
		once := Slug(in)
		if twice := Slug(once); twice != once {
			t.Errorf("not idempotent: %q -> %q -> %q", in, once, twice)
		}
	})
}

func BenchmarkSlug(b *testing.B) {
	for b.Loop() {
		Slug("Generics, testing and benchmarks")
	}
}

func ExampleGroupBy() {
	byTopic := GroupBy(lessons, func(l Lesson) string { return l.Topic })
	for _, topic := range slices.Sorted(maps.Keys(byTopic)) {
		fmt.Println(topic, len(byTopic[topic]))
	}
	// Output:
	// golang 2
	// nodejs 1
}
```

Run `go vet ./...` (it prints nothing), then `go test -v`. Expected output (timings vary):

```text
=== RUN   TestSlug
=== RUN   TestSlug/spaces
=== RUN   TestSlug/repeated_separators
=== RUN   TestSlug/edges_trimmed
=== RUN   TestSlug/empty
--- PASS: TestSlug (0.00s)
    --- PASS: TestSlug/spaces (0.00s)
    --- PASS: TestSlug/repeated_separators (0.00s)
    --- PASS: TestSlug/edges_trimmed (0.00s)
    --- PASS: TestSlug/empty (0.00s)
=== RUN   TestSum
--- PASS: TestSum (0.00s)
=== RUN   FuzzSlug
=== RUN   FuzzSlug/seed#0
=== RUN   FuzzSlug/seed#1
--- PASS: FuzzSlug (0.00s)
    --- PASS: FuzzSlug/seed#0 (0.00s)
    --- PASS: FuzzSlug/seed#1 (0.00s)
=== RUN   ExampleGroupBy
--- PASS: ExampleGroupBy (0.00s)
PASS
ok  	example.com/catalog	1.529s
```

Spaces in subtest names become underscores, and the fuzz test ran only its two seeds. Now run
`go test -run '^$' -bench . -benchmem`. The `-run '^$'` matches no test, so only the benchmark runs, and its
line reports nanoseconds, bytes and allocations per call to `Slug`. Finally, fuzz for ten seconds with
`go test -run '^$' -fuzz=FuzzSlug -fuzztime=10s`.

## Practice and self-review
- Remove the `~` from `~int` in `Number`. Read the compiler error, and explain why `Minutes` no longer fits.
- Move the code above the tests marker into `catalog.go` and run `go test -cover`. Why does coverage count only
  code outside `_test.go` files?
- Change `Slug` so that it no longer trims hyphens. Which subtests fail? Does the fuzzer still pass, and why?
- Write `Max[T cmp.Ordered](items []T) (T, bool)` that returns `false` for an empty slice, with a table test.
- Rewrite `Slug` without `regexp`, using `strings.Builder`. Compare both versions with `-count=10` and
  `benchstat`.

## References
- [Tutorial: getting started with generics](https://go.dev/doc/tutorial/generics)
- [Package testing](https://pkg.go.dev/testing)
- [Go fuzzing](https://go.dev/doc/security/fuzz/)
- [More predictable benchmarking with testing.B.Loop](https://go.dev/blog/testing-b-loop)
