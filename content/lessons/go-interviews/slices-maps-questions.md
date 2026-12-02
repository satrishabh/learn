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

@@CODE:slices@@

Run `go run slices.go`. Expected output:

@@OUT:slices@@

The first line shows both appends writing the same slot, so `x` changed after it was created. The second line
shows the sub-slice overwriting `nums[2]`, and the third shows the full slice expression preventing it.

## Practise it

**Practice:** Write `func removeAt(s []int, i int) []int` that removes element `i` and preserves order. Then call it
on a slice you still use afterwards, and explain what happened to the original. Fix it so the caller's slice is
never changed, and state the cost of the fix.

## References
- [Go slices: usage and internals](https://go.dev/blog/slices-intro)
- [Go maps in action](https://go.dev/blog/maps)
- [Fixing for loops in Go 1.22](https://go.dev/blog/loopvar-preview)
- [Package `slices`](https://pkg.go.dev/slices)
