**Baseline:** Go 1.27 (checked with go1.27.4). **Prerequisites:** the Go topic's basics and structs lessons.

Screening calls often open with questions about values. They sound simple, but each has a precise answer, and
most of them come down to one rule: **Go copies**.

## Everything is passed by value

Assignment, function arguments and method receivers all copy the value. What "the value" is depends on the type:

| Type | What gets copied |
|---|---|
| `int`, `bool`, `string`, arrays, structs | The whole value (a string copies a small header; its bytes are shared but immutable) |
| Pointer | The address. Both copies point to the same variable |
| Slice | The slice header: pointer, length and capacity. The elements are shared |
| Map, channel, function | A reference to the same underlying runtime object |
| Interface | The pair of dynamic type and value |

So "Go passes slices by reference" is the classic imprecise answer. A function can change a slice's **elements**,
but an `append` inside the function changes only its own copy of the length (step 3 shows this).

## Value or pointer semantics?

Use a **pointer receiver** when the method must change the receiver, when the struct is large, or when it
contains something that must not be copied, such as a `sync.Mutex`. Use a **value receiver** for small, immutable
values such as `time.Time` or a `Point`. Don't mix them on one type without a reason: the method set rules in
step 4 make mixed types awkward to use through interfaces.

**Trap:** calling a pointer method on a value works only if the value is **addressable**. `c.IncPointer()` on a
local variable becomes `(&c).IncPointer()`. A map element isn't addressable, so `m["a"].IncPointer()` doesn't
compile.

## Zero values

Every variable starts at its type's zero value. There is no "uninitialised" state.

| Type | Zero value |
|---|---|
| Numbers, `bool`, `string` | `0`, `false`, `""` |
| Pointer, slice, map, channel, function, interface | `nil` |
| Struct, array | Every field or element set to its zero value |

Good Go types make the zero value useful: a zero `sync.Mutex` is unlocked, a zero `bytes.Buffer` or
`strings.Builder` is empty and ready. A nil slice works with `len`, `append` and `range`. A nil map can be read
(it returns the zero value), but **writing to a nil map panics** with `assignment to entry in nil map`.

## Structs and embedding

Go has no inheritance. **Embedding** a type in a struct promotes its fields and methods, so `dog.Describe()` calls
`dog.Animal.Describe()`. This is composition with shorter names, not subclassing:

- The embedded type doesn't know about the outer type. If `Animal.Describe` calls `a.Sound()`, it always calls
  `Animal.Sound`, even when `Dog` defines its own `Sound`. There is no virtual dispatch on embedded types.
- A field or method on the outer type hides the promoted one with the same name.
- Embedding a type also promotes its methods into the outer type's method set, so the outer type may satisfy
  interfaces you didn't intend. Embed on purpose.

## Comparison rules

`==` works on booleans, numbers, strings, pointers, channels and interfaces. Structs and arrays are comparable when
all their fields or elements are. **Slices, maps and functions are not comparable**, except to `nil`. That gives
three traps:

- A struct with a slice field can't use `==` and can't be a map key. The compiler says `struct containing []int
  cannot be compared`.
- Two interface values are equal when they hold the same dynamic type and equal values. If that type isn't
  comparable, the comparison compiles but **panics at run time** with `comparing uncomparable type []int`.
- Pointers compare by address, not by what they point to.

Use `slices.Equal`, `maps.Equal` or a hand-written method when you need value equality for these types.

## Strings, bytes and runes

- A `string` is an **immutable sequence of bytes**. It usually holds UTF-8, but nothing enforces that.
- `len(s)` counts **bytes**. `s[i]` is a **byte**. `utf8.RuneCountInString(s)` counts code points.
- `byte` is an alias for `uint8`, and `rune` is an alias for `int32` (one Unicode code point).
- `for i, r := range s` decodes UTF-8: `i` is the **byte offset** where each rune starts, and `r` is the rune. An
  invalid byte decodes as `U+FFFD`, the replacement character, and the loop moves on one byte.
- `[]byte(s)` and `string(b)` copy, because strings are immutable. Build strings with `strings.Builder`.
- `string(65)` is `"A"`, not `"65"`. `go vet` warns about converting an `int` to a string. Use
  `strconv.Itoa` for digits, or `string(rune(n))` when you do mean a code point.

## Worked example

Save as `values.go`.

```go
package main

import (
	"fmt"
	"strings"
	"unicode/utf8"
)

type Point struct{ X, Y int }

type Counter struct{ n int }

func (c Counter) IncValue()    { c.n++ } // works on a copy
func (c *Counter) IncPointer() { c.n++ } // works on the caller's value

type Animal struct{ Name string }

func (a Animal) Describe() string { return "animal " + a.Name }

type Dog struct {
	Animal // embedded: its fields and methods are promoted
	Breed  string
}

func main() {
	var p Point
	var s []int
	var m map[string]int
	var ptr *Point
	fmt.Println(p, s == nil, len(s), m == nil, m["missing"], ptr == nil)

	a := Point{1, 2}
	b := a // assignment copies the whole struct
	b.X = 10
	fmt.Println(a, b, a == Point{1, 2})

	var c Counter
	c.IncValue()
	c.IncPointer() // Go takes &c for you because c is addressable
	fmt.Println(c.n)

	d := Dog{Animal: Animal{Name: "Rex"}, Breed: "collie"}
	fmt.Println(d.Describe(), d.Name, d.Animal.Name)

	word := "héllo"
	fmt.Println(len(word), utf8.RuneCountInString(word), word[1])
	var parts []string
	for i, r := range word { // i is a byte offset, r is a rune
		parts = append(parts, fmt.Sprintf("%d:%c", i, r))
	}
	fmt.Println(strings.Join(parts, " "))

	bs := []byte(word) // the conversion copies the bytes
	bs[0] = 'H'
	fmt.Println(word, string(bs))

	bad := string([]byte{0xff, 'a'})
	for _, r := range bad {
		fmt.Printf("%U ", r)
	}
	fmt.Println(utf8.ValidString(bad))
}
```

Run `go run values.go`. Expected output:

```text
{0 0} true 0 true 0 true
{1 2} {10 2} true
1
animal Rex Rex Rex
6 5 195
0:h 1:é 3:l 4:l 5:o
héllo Héllo
U+FFFD U+0061 false
```

Read it line by line. `b := a` copied the struct, so `a` kept `X: 1`. `IncValue` changed a copy and was lost, and
`IncPointer` changed `c`. `"héllo"` is six bytes but five runes, `word[1]` is the first byte of `é` (195), and the
`range` loop skips offset 2. Changing `bs` didn't change `word`.

## Interview questions

These answers were run with go1.27.4.

**Q: `const big = 1 << 100` compiles. Can you use it?**
Yes, in constant expressions: untyped constants have arbitrary precision, so `big >> 98` is `4`. Using it as a
value of a real type fails at compile time: `fmt.Println(big)` reports `cannot use big (untyped int constant
1267650600228229401496703205376) as int value in argument to fmt.Println (overflows)`.

**Q: What does `var b int8 = 127; b++` give?**
`-128`. Integer arithmetic on variables wraps silently at run time. Only constants are checked: `var b int8 = 128`
doesn't compile (`cannot use 128 (untyped int constant) as int8 value in variable declaration (overflows)`). Check
bounds yourself, or use `math/big`, when overflow matters.

**Q: Why is `err` still `nil` after `if ... { _, err := find() }`?**
`:=` inside the block declares a **new** `err` that shadows the outer one, so the outer `err` stayed `<nil>`
although `find` failed. The compiler accepts it, because the inner variable is used. Use `=` when you mean to assign
the outer variable; this shadowing is a common source of swallowed errors.

**Q: `for _, u := range users { u.Age++ }`: are the users updated?**
No: `u` is a **copy** of each element, and the slice still printed `[{a 30} {b 40}]`. Index into the slice,
`users[i].Age++`, which gave `[{a 31} {b 41}]`, or use a slice of pointers.

**Q: Should you compare `time.Time` values with `==`?**
No. `==` compares the whole struct, including the location and the monotonic clock reading: `t1 == t1.Round(0)` was
`false` (the copy has its monotonic reading stripped), while `t1.Equal(t2)` was `true`. Use `Equal`, `Before` and
`After`, and don't use `time.Time` as a map key without normalising it.

**Q: How does `encoding/json` encode a nil slice and an empty slice?**
Differently: a nil `[]string` became `null` and `[]string{}` became `[]`. API clients often break on `null` where
they expect an array, so initialise slices you return in JSON (`make([]T, 0)` or `[]T{}`).

## Practise it

**Practice:** Predict the output before running the example, then explain each line aloud. Then add a
`Tags []string` field to `Point` and fix every compile error without removing the field. Explain why `==` no
longer compiles and what you would use instead.

## References
- [The Go Programming Language Specification: comparison operators and method sets](https://go.dev/ref/spec)
- [Strings, bytes, runes and characters in Go](https://go.dev/blog/strings)
- [Go FAQ: pointers, methods and passing by value](https://go.dev/doc/faq)
- [Effective Go: embedding](https://go.dev/doc/effective_go)
