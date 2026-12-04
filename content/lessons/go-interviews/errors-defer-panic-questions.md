**Baseline:** Go 1.27 (checked with go1.27.4). **Prerequisites:** step 4 (interfaces and the nil interface trap).

Go has no exceptions for ordinary failures. Interviewers check that you handle errors as values, add useful
context, and know the few places where `panic` belongs.

## Errors are values

`error` is an interface with one method, `Error() string`. A function that can fail returns an `error` as its
last result, and the caller checks it straight away:

- Handle the error **once**. Either deal with it, or add context and return it. Logging it and also returning it
  produces the same failure several times in the logs.
- Add context as you return: `fmt.Errorf("load user %d: %w", id, err)`. The result reads like a chain:
  `load user 500: not found`.
- Error strings start in lower case and don't end with punctuation, because they are usually joined into longer
  messages.
- When a function returns an error, don't rely on its other results unless the docs say they are valid.

## Wrapping, `errors.Is` and `errors.As`

- `%w` in `fmt.Errorf` **wraps** the error, so callers can still inspect it. `%v` only copies the text, which
  hides the cause. Since Go 1.20, one `Errorf` call can wrap several errors, and `errors.Join` combines errors too.
- `errors.Is(err, target)` walks the chain and reports whether any error in it **equals** `target`. Use it instead
  of `err == target`, which only checks the outermost error.
- `errors.As(err, &target)` finds the first error in the chain that can be assigned to `target`, and sets it.
  `target` must be a non-nil pointer, usually to a pointer type like `*ValidationError`.
- Since Go 1.26, `errors.AsType[*ValidationError](err)` does the same and returns `(value, ok)`, with no target
  variable to declare.

## Sentinel, typed or opaque?

| Kind | Example | Use it when |
|---|---|---|
| Sentinel value | `io.EOF`, `fs.ErrNotExist`, `sql.ErrNoRows` | Callers only need to know **which** condition happened |
| Typed error | `*fs.PathError`, a `*ValidationError` with a field name | Callers need **data** about the failure |
| Opaque error | `errors.New` or `fmt.Errorf` with `%v` | Callers should only log it or fail |

Wrapping with `%w` makes the wrapped error part of your API, because callers may start to depend on it. Wrap on
purpose: use `%v` when the underlying error is an implementation detail you may change.

## `defer`

- Deferred calls run when the surrounding **function** returns, in **last-in, first-out** order.
- A deferred call's **arguments are evaluated immediately**, when the `defer` statement runs. A deferred closure
  reads variables when it finally runs, so it sees later changes.
- A deferred function can change **named result** values. This is how you add context to every error a function
  returns, or turn a recovered panic into an error.
- **Trap:** `defer f.Close()` inside a loop keeps every file open until the function ends. Move the loop body into
  its own function.
- **Trap:** for a file you **wrote**, `Close` can report a failed write. Check its error instead of deferring it
  blindly.

## `panic` and `recover`

`panic` is for programmer errors and broken invariants: an impossible state, a failed `Must` call at start-up,
an index out of range. It is not for expected failures like "user not found".

- `recover` stops a panic only when it is called **directly inside a deferred function**, in the **same goroutine**
  that panicked. A panic in any other goroutine still crashes the whole program.
- So a library that starts goroutines must recover inside each of them, if it recovers at all.
- `net/http` recovers a panic in a handler, logs the stack trace, and closes the connection (or resets the
  HTTP/2 stream), so one bad request doesn't stop the server. Don't rely on this for normal error handling.
- Some failures aren't panics and can't be recovered: `fatal error: concurrent map writes`, the
  "all goroutines are asleep" deadlock, and running out of memory.
- Since Go 1.21, in modules that declare `go 1.21` or later, `panic(nil)` panics with a `*runtime.PanicNilError`,
  so `recover` returns a non-nil value.

## Worked example

Save as `errs.go`.

```go
package main

import (
	"errors"
	"fmt"
	"io/fs"
	"os"
)

var ErrNotFound = errors.New("not found") // sentinel: compare with errors.Is

type ValidationError struct { // typed error: inspect with errors.As
	Field string
}

func (e *ValidationError) Error() string { return "invalid " + e.Field }

func loadUser(id int) error {
	switch {
	case id <= 0:
		return fmt.Errorf("load user %d: %w", id, &ValidationError{Field: "id"})
	case id > 100:
		return fmt.Errorf("load user %d: %w", id, ErrNotFound)
	}
	return nil
}

// safeDivide turns a panic into an error. The named result lets the
// deferred function change what the caller receives.
func safeDivide(a, b int) (result int, err error) {
	defer func() {
		if r := recover(); r != nil {
			err = fmt.Errorf("recovered: %v", r)
		}
	}()
	return a / b, nil
}

func deferOrder() {
	x := 1
	defer fmt.Println("deferred argument x =", x) // x is evaluated now
	defer func() { fmt.Println("closure sees x =", x) }()
	for i := range 3 {
		defer fmt.Println("loop defer", i)
	}
	x = 2
	fmt.Println("body done")
}

func main() {
	err := loadUser(500)
	fmt.Println(err)
	fmt.Println(errors.Is(err, ErrNotFound), err == ErrNotFound)

	err = loadUser(-1)
	var ve *ValidationError
	if errors.As(err, &ve) {
		fmt.Println("field:", ve.Field)
	}
	if ve2, ok := errors.AsType[*ValidationError](err); ok { // Go 1.26+
		fmt.Println("AsType field:", ve2.Field)
	}

	_, err = os.Open("no-such-file.txt")
	fmt.Println(errors.Is(err, fs.ErrNotExist))

	joined := errors.Join(ErrNotFound, &ValidationError{Field: "email"})
	isNotFound := errors.Is(joined, ErrNotFound)
	asValidation := errors.As(joined, &ve)
	fmt.Println(isNotFound, asValidation, ve.Field)

	fmt.Println(safeDivide(10, 0))
	deferOrder()
}
```

Run `go run errs.go`. Expected output:

```text
load user 500: not found
true false
field: id
AsType field: id
true
true true email
0 recovered: runtime error: integer divide by zero
body done
loop defer 2
loop defer 1
loop defer 0
closure sees x = 2
deferred argument x = 1
```

`err == ErrNotFound` is false because the sentinel is wrapped, but `errors.Is` finds it. `safeDivide` returns
`0` and an error because the deferred function set the named result `err`. In `deferOrder`, the loop's defers run
in reverse, the closure sees `x = 2`, and the first `defer` printed the `x` it captured as an argument.

## Interview questions

These answers were run with go1.27.4.

**Q: Are two `errors.New("boom")` values equal?**
No. `errors.New` returns a pointer (`*errors.errorString`), so `e1 == e2` was `false` even though both texts were
`boom`, and `errors.Is` compares the same way. That's why a sentinel is declared once, as a package-level variable,
and why matching on `err.Error()` text is fragile.

**Q: What does `errors.Unwrap` return for `fmt.Errorf("both: %w; %w", errA, errB)`?**
`nil`. An error that wraps several errors has an `Unwrap() []error` method, and `errors.Unwrap` only calls the
single-error form. `errors.Is` still found both `errA` and `errB`, and `errors.Join(errA, errB)` behaves the same
way (its text is the two messages on separate lines). Use `errors.Is` and `errors.As`, not `Unwrap`, to inspect a
chain.

**Q: What's wrong with `var ve *ValidationError; errors.As(err, ve)`?**
It passes the nil pointer itself instead of its address, so `errors.As` panicked with `errors: target must be a
non-nil pointer`. Pass `&ve`. `go vet` catches it before you run: `second argument to errors.As must be a non-nil
pointer to either a type that implements error, or to any interface type`.

**Q: Do deferred calls run when the program exits?**
Not with `os.Exit`: a program that deferred a print and then called `os.Exit(3)` printed only `exiting`, and its
exit status was 3. `log.Fatal` calls `os.Exit(1)`, so it skips defers too. An unrecovered panic is different: the
panicking goroutine's deferred calls run first (`deferred ran`), then the program prints `panic: first` and a stack
trace and exits with status 2. Keep `os.Exit` and `log.Fatal` in `main`, after cleanup.

**Q: A deferred function panics while another panic is in progress. What do you see?**
Both panics: the output started `panic: first` followed by an indented `panic: second`, and the program exited with
status 2. The second panic doesn't hide the first, but nothing recovered it, so a `defer` that can panic (closing a
resource, say) makes crash reports harder to read.

**Q: What does `for i := 0; i < 3; i++ { defer func() { fmt.Print(i, " ") }() }` print?**
`2 1 0`: since Go 1.22, each iteration of a `for` loop has its own `i`, and the defers run in reverse. The same
code in a module whose `go.mod` says `go 1.21` printed `3 3 3`, because every closure shared one variable, and
`go vet` warned `loop variable i captured by func literal`. The `go` line in `go.mod`, not the toolchain version,
decides which rule applies.

## Practise it

**Practice:** Write `func ReadConfig(path string) (Config, error)` that wraps the file error with the path, returns
a typed `*ConfigError` with the field name when validation fails, and returns a sentinel `ErrEmptyConfig` when the
file is empty. Write a caller that handles each case differently using `errors.Is` and `errors.As`.

## References
- [Working with errors in Go 1.13](https://go.dev/blog/go1.13-errors)
- [Package `errors`](https://pkg.go.dev/errors)
- [Defer, panic, and recover](https://go.dev/blog/defer-panic-and-recover)
- [Go Code Review Comments: error strings and handling errors](https://go.dev/wiki/CodeReviewComments)
