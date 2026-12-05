**Baseline:** Go 1.27 (checked with go1.27.4). **Prerequisites:** step 2 (values and copying).

Slices and maps are where most Go screening questions end up, because their behaviour follows from how they are
built. Explain the structure first, and the traps follow.

## The slice header

An array has a fixed length that is part of its type, and assigning an array copies every element. A **slice** is
a small header with three fields:

- a **pointer** to an element of a backing array;
- a **length**: how many elements you can index;
- a **capacity**: how many elements there are from the pointer to the end of the backing array.

Slicing (`s[1:3]`) makes a new header that points into the **same** backing array. Nothing is copied, so a write
through one slice is visible through the other.

## How `append` works

`append(s, v)` checks the capacity:

- If `len(s) < cap(s)`, it writes `v` into the existing backing array and returns a header with a longer length.
- Otherwise, it allocates a bigger array, copies the elements, writes `v`, and returns a header pointing to the new
  array. The growth rule is a runtime detail, so don't depend on the exact capacity.

Always use the result: `s = append(s, v)`. The caller's header doesn't change, which is why a function that
appends to a slice parameter must return the new slice.

## Aliasing traps

- **Two appends from one slice.** If `base` has spare capacity, `x := append(base, 1)` and `y := append(base, 2)`
  write the same slot, so `x` and `y` end up equal.
- **Appending to a sub-slice** can overwrite the parent's later elements, because the sub-slice's capacity runs to
  the end of the parent's array.
- **The fix** is to limit capacity with a full slice expression, `s[lo:hi:max]`, or to copy with `slices.Clone`.
  Then `append` has to allocate.
- **Memory retention.** A small slice of a huge array keeps the whole array alive. Clone the part you keep.

`copy(dst, src)` copies `min(len(dst), len(src))` elements and returns that number. It copies into the existing
length, so copying into a slice made with `make([]int, 0, n)` copies nothing.

## nil and empty slices

A nil slice (`var s []int`) and an empty slice (`[]int{}`) both have length 0, and `len`, `range` and `append` work
on both. They differ in `s == nil`, in `reflect.DeepEqual`, and in encoding: `encoding/json` writes `null` for a
nil slice and `[]` for an empty one. Check emptiness with `len(s) == 0`, not `s == nil`.

## Maps

- A map value refers to a runtime hash table, so a function that receives a map changes the caller's map. Since
  Go 1.24 the table is implemented as a Swiss Table, but the language rules are unchanged.
- **Reading a missing key returns the zero value.** Use comma-ok, `v, ok := m[k]`, when zero is a valid value.
- **Iteration order is not specified**, and the runtime deliberately varies it. Sort the keys when output order
  matters: `slices.Sorted(maps.Keys(m))`.
- Deleting entries while ranging over the map is safe. Entries added during the loop may or may not be visited.
- Map elements aren't addressable. `m["a"].X = 1` doesn't compile (`cannot assign to struct field m["a"].X in
  map`). Copy the struct out, change it and store it back, or store pointers.
- Writing to a **nil map** panics. Create maps with `make` or a literal.
- Maps are **not safe for concurrent writes**. The runtime usually detects them and stops the program with
  `fatal error: concurrent map writes`, which `recover` can't catch. Guard the map with a mutex (step 8).

## Loop variables since Go 1.22

Before Go 1.22, a `for` loop had **one** variable shared by every iteration, so closures and goroutines created in
the loop often all saw the last value. Since Go 1.22, **each iteration has its own variable**. The new behaviour
applies to modules whose `go.mod` says `go 1.22` or later. A module that says `go 1.21` keeps the old behaviour,
even when built with a newer toolchain.

Two related traps that did not change:

- The range value is a **copy**. `for _, item := range items { item.Count++ }` changes the copy, not the slice.
  Use the index: `items[i].Count++`.
- The range expression is evaluated **once**, before the loop starts.

## Worked example

Save as `slices.go`.

```go
package main

import (
	"encoding/json"
	"fmt"
	"maps"
	"slices"
	"strings"
)

func main() {
	// Two appends to the same slice share its spare capacity.
	base := make([]int, 3, 4)
	x := append(base, 1)
	y := append(base, 2) // writes to the same backing array slot as x[3]
	fmt.Println(x, y, len(base), cap(base))

	// A sub-slice can overwrite its parent's elements.
	nums := []int{1, 2, 3, 4, 5}
	head := nums[:2]
	head = append(head, 99) // cap(head) is 5, so this writes nums[2]
	fmt.Println(nums, head)

	// A full slice expression caps the capacity, so append must copy.
	nums = []int{1, 2, 3, 4, 5}
	safe := nums[:2:2]
	safe = append(safe, 99)
	fmt.Println(nums, safe)

	// copy copies min(len(dst), len(src)) elements.
	dst := make([]int, 2)
	n := copy(dst, []int{7, 8, 9})
	fmt.Println(n, dst)

	// nil and empty slices behave the same, except where nil is observable.
	var nilSlice []string
	empty := []string{}
	a, _ := json.Marshal(nilSlice)
	b, _ := json.Marshal(empty)
	fmt.Println(len(nilSlice), len(empty), nilSlice == nil, empty == nil, string(a), string(b))

	// Map iteration order is unspecified: sort the keys for stable output.
	ages := map[string]int{"cara": 31, "abe": 40, "bo": 25}
	var pairs []string
	for _, k := range slices.Sorted(maps.Keys(ages)) {
		pairs = append(pairs, fmt.Sprintf("%s=%d", k, ages[k]))
	}
	fmt.Println(strings.Join(pairs, " "))

	// comma-ok tells "missing" apart from "present with the zero value".
	ages["dee"] = 0
	_, okDee := ages["dee"]
	_, okEve := ages["eve"]
	fmt.Println(ages["dee"], okDee, ages["eve"], okEve)

	// Since Go 1.22, each loop iteration has its own variable.
	var prints []func() int
	for i := range 3 {
		prints = append(prints, func() int { return i })
	}
	var got []int
	for _, f := range prints {
		got = append(got, f())
	}
	fmt.Println(got)
}
```

Run `go run slices.go`. Expected output:

```text
[0 0 0 2] [0 0 0 2] 3 4
[1 2 99 4 5] [1 2 99]
[1 2 3 4 5] [1 2 99]
2 [7 8]
0 0 true false null []
abe=40 bo=25 cara=31
0 true 0 false
[0 1 2]
```

The first line shows both appends writing the same slot, so `x` changed after it was created. The second line
shows the sub-slice overwriting `nums[2]`, and the third shows the full slice expression preventing it.

## Interview questions

These answers were run with go1.27.4.

**Q: How does a slice's capacity grow as you append?**
Appending 2,000 ints one at a time gave capacities `4 8 16 32 64 128 256 512 848 1280 1792 2560`: doubling up to
256 elements, then growing by a smaller factor that tends towards 1.25. Byte slices started at 32. The runtime also
rounds up to its memory size classes, so the numbers vary by element size and Go version. When you know the final
size, `make([]T, 0, n)` avoids every reallocation.

**Q: You delete every key from a map of 1,000,000 entries. Is the memory freed?**
No. A `map[int][128]byte` with a million entries used 287 MiB, and after deleting every key it still used 287 MiB
with `len` 0. `clear(m)` didn't release it either, and the map stayed at 287 MiB after inserting one key. Only
replacing it with a new map dropped the heap to 0 MiB. A `map[int]int` behaved the same way at 36 MiB. The table
never shrinks, so rebuild long-lived maps that were once large. One detail: keys and values larger than 128 bytes
are stored outside the table, so deleting those entries frees the values. A `map[int][256]byte` fell from 280 MiB
to 36 MiB, the size of the table that remained.

**Q: You change an element inside `for i, v := range x`. Does `v` see the change?**
It depends on whether `x` is an array or a slice. Ranging over an **array** copies the array first, so setting
`arr[2] = 100` in the first iteration still printed `1 2 3`. Ranging over a **slice** copies only the header, so the
same change printed `1 2 100`.

**Q: What happens when you use `NaN` as a map key?**
`NaN != NaN`, so every `m[math.NaN()] = ...` adds a **new** entry: two assignments gave `len(m)` 2, and looking
`NaN` up returned `ok == false`. Deleting each key in a range loop left both entries. `clear(m)`, added in Go 1.21,
removed them.

**Q: What does `slices.Delete(s, 1, 2)` do to `s` itself?**
It shifts the elements down in the same backing array and, since Go 1.22, zeroes the elements left at the end. With
`s := []int{1, 2, 3, 4}`, the result was `[1 3 4]` and `s` became `[1 3 4 0]`. Use the returned slice and treat the
old one as invalid; the zeroing lets the garbage collector free pointers in the removed slots.

**Q: Can you convert a slice to an array?**
Yes, since Go 1.20: `[3]int(s)` copies the elements, so changing the array left `s` unchanged, while
`(*[3]int)(s)` (allowed since Go 1.17) points into the slice's backing array, so writes through it changed `s`.
If the slice is too short, the conversion panics: `cannot convert slice with length 3 to array or pointer to array
with length 4`. Arrays, unlike slices, support `==` and can be map keys.

## Practise it

**Practice:** Write `func removeAt(s []int, i int) []int` that removes element `i` and preserves order. Then call it
on a slice you still use afterwards, and explain what happened to the original. Fix it so the caller's slice is
never changed, and state the cost of the fix.

## References
- [Go slices: usage and internals](https://go.dev/blog/slices-intro)
- [Go maps in action](https://go.dev/blog/maps)
- [Fixing for loops in Go 1.22](https://go.dev/blog/loopvar-preview)
- [Package `slices`](https://pkg.go.dev/slices)
