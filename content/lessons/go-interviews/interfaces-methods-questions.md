**Baseline:** Go 1.27 (checked with go1.27.4). **Prerequisites:** step 2; the Go topic's structs and interfaces
lesson.

Interfaces are Go's main tool for abstraction, and they come with Go's most famous trap. Generics, added in
Go 1.18, are the follow-up question.

## Implicit satisfaction

A type satisfies an interface by having its methods. There is no `implements` keyword. Three consequences
interviewers like to hear:

- **Define interfaces where they're used.** The consumer declares the small interface it needs, and any type with
  those methods fits, including types from packages that have never heard of it. A common rule of thumb is
  "accept interfaces, return concrete types".
- **Keep them small.** `io.Reader`, `io.Writer`, `fmt.Stringer` and `error` each have one method. Small interfaces
  are easy to satisfy, fake in tests and compose (`io.ReadWriter` embeds both).
- **Check satisfaction at compile time** when it matters: `var _ Shape = (*Circle)(nil)`.

`any` is an alias for `interface{}`, the interface with no methods.

## Method sets

The method set decides which types satisfy an interface:

- The method set of `T` contains the methods with **value receivers**.
- The method set of `*T` contains methods with value **and** pointer receivers.

So if `Area` has a pointer receiver, `*Circle` satisfies `Shape` but `Circle` doesn't. The compiler says
`Circle does not implement Shape (method Area has pointer receiver)`. The reason: an interface may hold a copy of
the value, and a pointer method on that copy could not change the original.

Methods can be called on a nil pointer receiver. That is legal and sometimes useful, as long as the method checks
for nil before using the fields.

## The nil interface trap

An interface value is a pair: **(dynamic type, dynamic value)**. It equals `nil` only when **both** are nil.

In the worked example below, `find` declares `var err *NotFoundError`, leaves it nil on success, and returns it as
an `error`. The returned interface holds `(*NotFoundError, nil)`. The caller's `if err != nil` is true, even
though the pointer inside is nil. The fix is to return a literal `nil`
on success, and to declare error variables as `error`, not as a concrete pointer type. Mention that the Go FAQ
covers this exact case: it shows you recognise it as a known pitfall, not an obscure bug.

## Type assertions and type switches

- `v := x.(T)` panics if `x` doesn't hold a `T`. `v, ok := x.(T)` never panics.
- If `T` is an interface type, the assertion checks whether the dynamic value **satisfies** `T`.
- A type switch, `switch v := x.(type)`, picks the **first** matching case, so put specific cases before broader
  interface cases. `case nil` matches a nil interface.
- For errors, use `errors.As` instead of asserting directly, because the error may be wrapped (step 5).

## Generics

A type parameter lists its **constraint**, which is an interface describing the allowed types:

- `any` allows every type. `comparable` allows types that support `==`, such as map keys.
- `cmp.Ordered` allows types that support `<`. It uses `~int`, `~string` and similar terms: `~T` means "any type
  whose underlying type is `T`", so a `type Celsius float64` works too.
- The compiler usually infers type arguments: `Max(3, 9)` doesn't need `Max[int]`.

**When to use generics:** for code that is the same for every element type, such as functions on slices, maps
and channels, or container types. **When to use interfaces:** when the behaviour differs per type. If you only
call methods on a value, an ordinary interface parameter is simpler than a type parameter.

Since Go 1.27, a method can declare its own type parameters. Interface methods can't, and a generic method can't
implement an interface method. Many codebases use older versions, so mention the version if you use this.

## Worked example

Save as `interfaces.go`.

```go
package main

import (
	"cmp"
	"fmt"
	"math"
)

type Shape interface {
	Area() float64
}

type Rect struct{ W, H float64 }

func (r Rect) Area() float64 { return r.W * r.H } // value receiver

type Circle struct{ R float64 }

func (c *Circle) Area() float64 { return math.Pi * c.R * c.R } // pointer receiver

type NotFoundError struct{ Key string }

func (e *NotFoundError) Error() string { return "not found: " + e.Key }

// find has a bug: it returns a typed nil pointer inside a non-nil error.
func find(key string) error {
	var err *NotFoundError
	if key == "" {
		err = &NotFoundError{Key: key}
	}
	return err
}

// findFixed returns a literal nil when there is no error.
func findFixed(key string) error {
	if key == "" {
		return &NotFoundError{Key: key}
	}
	return nil
}

func describe(v any) string {
	switch x := v.(type) {
	case nil:
		return "nil"
	case int:
		return fmt.Sprintf("int %d", x)
	case fmt.Stringer:
		return "stringer " + x.String()
	case error:
		return "error " + x.Error()
	default:
		return fmt.Sprintf("other %T", x)
	}
}

type Celsius float64

func (c Celsius) String() string { return fmt.Sprintf("%.1fC", float64(c)) }

// Max works for any type whose underlying type is ordered.
func Max[T cmp.Ordered](first T, rest ...T) T {
	best := first
	for _, v := range rest {
		if v > best {
			best = v
		}
	}
	return best
}

func main() {
	shapes := []Shape{Rect{2, 3}, &Rect{1, 1}, &Circle{1}}
	// Circle{1} would not compile: Area is in the method set of *Circle only.
	for _, s := range shapes {
		fmt.Printf("%T %.2f\n", s, s.Area())
	}

	err := find("a")
	fmt.Println(err == nil, err.(*NotFoundError) == nil)
	fmt.Println(findFixed("a") == nil)

	if r, ok := shapes[0].(Rect); ok {
		fmt.Println("asserted", r.W)
	}
	_, ok := shapes[0].(*Circle)
	fmt.Println("is *Circle:", ok)

	fmt.Println(describe(nil), "|", describe(42), "|", describe(Celsius(21.5)))
	fmt.Println(describe(&NotFoundError{Key: "k"}), "|", describe(2.5))
	fmt.Println(Max(3, 9, 4), Max("pear", "apple"), Max(Celsius(10), Celsius(-2)))
}
```

Run `go run interfaces.go`. Expected output:

```text
main.Rect 6.00
*main.Rect 1.00
*main.Circle 3.14
false true
true
asserted 2
is *Circle: false
nil | int 42 | stringer 21.5C
error not found: k | other float64
9 pear 10.0C
```

`find` returns an interface holding a nil `*NotFoundError`, so it compares as not nil, while the pointer inside
is nil. `Celsius` matches the `fmt.Stringer` case before the `error` case, and `Max` works for `Celsius` because
its underlying type is `float64`.

## Interview questions

These answers were run with go1.27.4.

**Q: Can a `map[any]int` use any value as a key?**
It compiles for any key, but the dynamic type must be comparable. `m[1]` and `m["x"]` worked, and `m[[]int{1}] = 3`
panicked at run time with `runtime error: hash of unhashable type []int`. The compiler can't check what an
interface will hold, so the check moves to run time.

**Q: A struct embeds `io.ReadWriter` but only defines `Read`. Does it satisfy `io.ReadWriter`?**
Yes: the embedded interface field promotes `Write`, so it compiles. But the field is nil, so `Read` returned `EOF`
and `Write` panicked with `invalid memory address or nil pointer dereference`. This is a quick way to fake one
method of a large interface in a test, and a trap anywhere else.

**Q: You take a method value `show := c.Show`, then change `c`. What does `show()` see?**
It depends on the receiver. With a value receiver, the method value copied `c` when it was taken, so `show()` still
printed `1` after `c.n = 2`. With a pointer receiver, `c.Ptr` captured `&c` and printed `2`. Assigning `c` to an
interface also copied it: the interface's `Show` printed `1`.

**Q: A generic `Equal[T comparable](a, b T)` compiles. Can `a == b` still panic?**
Yes. Since Go 1.20, `any` satisfies `comparable`, so `Equal[any]([]int{1}, []int{1})` compiled and then panicked:
`runtime error: comparing uncomparable type []int`. `comparable` guarantees `==` is allowed, not that it can't
panic for interface types.

**Q: Can you use a type switch on a value of type parameter `T`?**
Not directly: `switch v.(type)` failed with `cannot use type switch on type parameter value v`. Convert it first,
`switch any(v).(type)`, which compiled and returned `int` and `other`. If you need many type cases, an interface
with a method is usually a better design than a generic function.

**Q: Why does `func count(r *io.Reader)` fail to compile when it calls `r.Read`?**
`r.Read undefined (type *io.Reader is pointer to interface, not interface)`. An interface value already holds a
pointer or a value, so you almost never need a pointer to an interface. Take `io.Reader`.

## Practise it

**Practice:** Write a `Store` interface with `Get(key string) (string, error)` and two implementations: an
in-memory map and a fake that always fails. Make one method use a pointer receiver, show the compile error you get
when you assign a value, and fix it. Then write a test that would catch the typed-nil error bug.

## References
- [The Go Programming Language Specification: interface types and method sets](https://go.dev/ref/spec)
- [Go FAQ: why is my nil error value not equal to nil?](https://go.dev/doc/faq)
- [Tutorial: getting started with generics](https://go.dev/doc/tutorial/generics)
- [When to use generics](https://go.dev/blog/when-generics)
