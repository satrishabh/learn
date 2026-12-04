**Baseline:** Go 1.27 (checked with go1.27.4). **Prerequisites:** the Coding Interviews track; steps 2 and 3.

In a coding round, the algorithm matters most, but the Go you write is judged too. Go has a small standard
toolkit and no built-in collections beyond slices and maps, so know how to build what you need quickly.

## Choose the right structure quickly

| You need | Use | Avoid |
|---|---|---|
| Count or look up by key | `map[string]int`; `counts[w]++` works because a missing key reads as 0 | Checking `ok` before every increment |
| Seen-before checks | `map[T]struct{}` (no built-in set) | Scanning a slice with `slices.Contains` in a loop |
| Stack | A slice: `append` to push, `s[len(s)-1]` and `s = s[:len(s)-1]` to pop | `container/list` |
| Queue for BFS | A slice with `q = q[1:]`, or a head index | Removing from the front with `append(q[:0], q[1:]...)` |
| Top-k or next-smallest | `container/heap`: implement `Len`, `Less`, `Swap`, `Push`, `Pop` | Sorting everything for each query |
| Sort with a custom order | `slices.SortFunc` with `cmp.Compare`, chained with `cmp.Or` | Subtraction in a comparator |
| Build a string | `strings.Builder` | `+=` in a loop |
| Parse numbers | `strconv.Atoi`, `strconv.ParseInt`, and check the error | `fmt.Sscanf` in a hot loop |

Since Go 1.21 you have `min` and `max` built-ins and the `slices` and `maps` packages. Since Go 1.22,
`for i := range n` counts from 0 to n-1. If the interviewer's environment is older, say so and adapt.

## Traps that cost points

- **Integer overflow.** Overflow wraps silently. `int` is 64 bits on 64-bit platforms and 32 bits on 32-bit ones.
  Use `int64` when the size matters, and compute a midpoint as `lo + (hi-lo)/2`.
- **Division and remainder.** Integer division truncates toward zero, and `%` takes the sign of the dividend:
  `-7 / 2` is `-3` and `-7 % 3` is `-1`. A "wrap around" index needs `((i % n) + n) % n`.
- **Bytes and characters.** `s[i]` is a byte. For non-ASCII input, convert to `[]rune` or `range` over the string.
- **Map order.** Iteration order is random. If the expected output has an order, sort it.
- **Slices in backtracking.** Appending `path` to `results` stores the header, and the next step overwrites the
  shared array. Store `slices.Clone(path)` instead.
- **Shadowing.** `x, err := f()` inside an `if` or `for` block declares new variables that hide the outer ones.
  The outer `err` stays nil.
- **Compile errors.** Unused variables and imports don't compile. Delete debugging leftovers before you run.
- **Reading big input.** `bufio.Scanner` stops with `bufio.ErrTooLong` on a line over its default 64 KiB limit, and
  `Scan` just returns false. Check `scanner.Err()`, and call `scanner.Buffer` to raise the limit.

## Talk about complexity in Go terms

Know the costs behind the calls you make. `append` is amortised O(1). `s = s[1:]` is O(1), but the dropped
elements stay in memory until the backing array is freed. Map operations are O(1) on average. `slices.Contains`
and `slices.Index` are O(n). `s += t` in a loop is O(n²) in total, because each step copies the whole string.
`slices.Sort` is O(n log n). Saying "this `slices.Contains` makes the loop O(n²), so I'll use a map" shows you
understand what the code does.

## Worked example: group anagrams

**Problem:** given a list of words, group the words that are anagrams of each other, ignoring case. Return the
groups largest first, and order groups of equal size by their first word.

**Approach:** for each word, build a key by lower-casing it and sorting its runes. Words with the same key are
anagrams, so collect them in a `map[string][]string`. A map has no order, so copy the groups into a slice and sort
it. With n words of at most k letters, that is O(n · k log k) for the keys, plus O(g log g) to sort g groups. Space
is O(n · k).

Save as `anagrams.go`.

```go
package main

import (
	"cmp"
	"fmt"
	"math"
	"slices"
	"strings"
)

// groupAnagrams groups words that use the same letters, ignoring case.
// Each group keeps the input order; groups are ordered by size (largest
// first), then by their first word.
func groupAnagrams(words []string) [][]string {
	groups := make(map[string][]string)
	for _, w := range words {
		runes := []rune(strings.ToLower(w)) // runes, not bytes: "é" is two bytes
		slices.Sort(runes)
		key := string(runes)
		groups[key] = append(groups[key], w)
	}

	result := make([][]string, 0, len(groups))
	for _, g := range groups { // map order is random, so sort afterwards
		result = append(result, g)
	}
	slices.SortFunc(result, func(a, b []string) int {
		return cmp.Or(
			cmp.Compare(len(b), len(a)), // larger groups first
			strings.Compare(a[0], b[0]), // then alphabetically
		)
	})
	return result
}

func main() {
	words := []string{"listen", "Silent", "enlist", "google", "café", "face", "éfac", "inlets"}
	for _, g := range groupAnagrams(words) {
		fmt.Println(g)
	}
	fmt.Println(len(groupAnagrams(nil)))

	// int is 64 bits on 64-bit platforms, and overflow wraps silently.
	big := math.MaxInt64
	big++
	fmt.Println(big == math.MinInt64)

	// No built-in set: use a map with empty-struct values.
	seen := map[string]struct{}{}
	for _, w := range []string{"go", "rust", "go"} {
		seen[w] = struct{}{}
	}
	fmt.Println(len(seen))
}
```

Run `go run anagrams.go`. Expected output:

```text
[listen Silent enlist inlets]
[café éfac]
[face]
[google]
0
true
2
```

Sorting runes, not bytes, puts `café` and `éfac` in the same group, because `é` is two bytes in UTF-8. Without
the final sort, groups would print in a different order on different runs. The last lines show silent overflow
and the map-as-set idiom.

**Tests to say aloud:** empty input (`nil` returns no groups, not a panic), one word, mixed case, non-ASCII
letters, duplicate words, and every word in one group. State your choice for duplicates: here, both copies stay in
the group.

## Interview questions

These answers were run with go1.27.4.

**Q: Is `sort.Slice` stable?**
No. Sorting 100 items by a key that is 0 or 1 with `sort.Slice` left equal keys out of input order: the first three
results came from positions 76, 92 and 2. `slices.SortStableFunc` (or `sort.SliceStable`) kept them in order. When
the expected output breaks ties by input position, use a stable sort, or add the tie-breaker to the comparison.

**Q: What's wrong with `slices.SortFunc(nums, func(x, y int) int { return x - y })`?**
The subtraction can overflow. Sorting `[1, math.MinInt64, 0]` with it gave `[0 1 -9223372036854775808]`, because
`math.MinInt64 - 1` wraps to a large positive number. `cmp.Compare` never overflows and gave
`[-9223372036854775808 0 1]`. It also handles `NaN` for floats.

**Q: How many fields do `strings.Split("", ",")` and `strings.Fields("")` return?**
`Split` returned 1 (a single empty string) and `Fields` returned 0. `Split("a,b,", ",")` returned 3, ending with an
empty string, while `Fields("  a  b ")` returned `[a b]`. Parsing input with `Split` and no length check is a
common source of an empty "word" or a failed `Atoi` on `""`.

**Q: What does `strconv.Atoi` do with bad input?**
It returns an error you must check: `"12a"` gave `strconv.Atoi: parsing "12a": invalid syntax`, and so did `" 42"`
with a leading space, so call `strings.TrimSpace` first. `"99999999999999999999"` gave `value out of range` and
returned `9223372036854775807`, the largest `int`, not 0.

**Q: How do you reverse a string?**
Reverse its runes, not its bytes. Reversing the bytes of `"héllo"` gave `"oll\xa9\xc3h"`, which isn't valid UTF-8,
because `é` is two bytes. Converting to `[]rune`, `slices.Reverse`, and converting back gave `"olléh"`. Letters
built from combining marks still come apart; mention that if the input can contain them.

**Q: Does `slices.Clone(grid)` copy a 2-D grid?**
Only the outer slice. The rows are slice headers that point at the same arrays, so `shallow[0][0] = 99` changed the
original grid to `[[99 2] [3 4]]`. Clone each row (`deep[r] = slices.Clone(grid[r])`) when a search or a simulation
needs its own copy of the board.

## Practise it

**Practice:** Solve "top k frequent words" (most frequent first, ties alphabetical) twice, in under 20 minutes
each, while talking. First sort all the words with `slices.SortFunc` and `cmp.Or`. Then use `container/heap` to keep
only k entries, and compare the two complexities aloud.

## References
- [Package `slices`](https://pkg.go.dev/slices)
- [Package `cmp`](https://pkg.go.dev/cmp)
- [Package `container/heap`](https://pkg.go.dev/container/heap)
- [Package `strings`](https://pkg.go.dev/strings)
