**Baseline:** Python 3.15 (CPython 3.15.2). **Prerequisites:** the Coding Interviews track; collections and
complexity (step 4).

In a coding round the algorithm matters most, but your Python is judged too. Short, idiomatic code with the right
standard-library tool leaves more time for the algorithm and the tests. This lesson covers the toolkit, the
traps, and a worked problem.

## Choose the right tool quickly

| You need | Use | Avoid |
|---|---|---|
| Count things | `Counter(items)`, then `most_common(k)` | A dict with `if key in d` checks |
| Group things | `defaultdict(list)` | `d.setdefault(k, []).append(x)` everywhere |
| Seen-before checks | A `set` | `x in some_list` inside a loop |
| Queue for BFS | `deque` with `append` and `popleft` | `list.pop(0)`, which is O(n) |
| Stack | A `list` with `append` and `pop` | Anything else |
| Top-k, next-smallest, scheduling | `heapq` | Sorting again for every query |
| Search in sorted data | `bisect` | A linear scan |
| Memoised recursion | `@functools.cache` | A hand-written memo dict passed around |
| Pairs and composite keys | Tuples: `(row, col)` | Strings like `f"{row},{col}"` |

Idioms that save time: `enumerate(xs)` for index and value, `zip(a, b, strict=True)` (3.10+) when lengths must
match, `sorted(xs, key=...)`, `min(xs, key=...)`, `any`/`all` with a generator, `divmod(a, b)`, `math.inf` as a
starting minimum, and tuple unpacking for swaps (`a, b = b, a`).

## Sorting with keys

- `sorted` returns a new list; `list.sort()` sorts in place and returns `None`. Writing `xs = xs.sort()` is a
  classic slip.
- Python's sort is **stable**: equal keys keep their input order. So you can sort by a secondary key first, then
  by the primary key.
- For "most frequent first, then alphabetical", use one tuple key: `key=lambda w: (-count[w], w)`. Negating
  works for numbers. For strings in descending order, use `reverse=True` on a separate stable sort pass.
- `functools.cmp_to_key` exists for comparator functions, but a key function is almost always simpler and faster.

## Integer and number behaviour

- `int` has **arbitrary precision**. There is no overflow, so no `long` and no `addExact`. Big numbers just get
  slower.
- `//` floors towards **negative infinity**: `-7 // 2 == -4`. `%` takes the sign of the divisor: `-7 % 2 == 1`.
  `int(-3.5)` truncates towards zero, giving `-3`. To divide like C or Java, which truncate, compute
  `abs(a) // abs(b)` and apply the sign. `int(a / b)` goes through a float and loses precision for big numbers.
- `round` uses **round half to even**: `round(2.5) == 2` and `round(3.5) == 4`.
- Floats are binary: `0.1 + 0.2 == 0.3` is `False`. Use `math.isclose`, integers (cents), or `decimal.Decimal`.
- Converting an int with more than 4,300 digits to `str` raises `ValueError`. It's a CPython guard against
  denial-of-service inputs, present in every supported version. `sys.set_int_max_str_digits` changes the limit.

## Other traps that cost points

- **Recursion depth:** the default limit (`sys.getrecursionlimit()`) is 1000. A recursive DFS on a 100,000-node
  path raises `RecursionError`. Say you'd convert it to an explicit stack. Raising the limit with
  `sys.setrecursionlimit` is a last resort.
- **Grids:** `[[0] * cols] * rows` repeats one row. Use a comprehension.
- **Shadowing built-ins:** naming a variable `list`, `dict`, `sum`, `max`, `id` or `input` breaks later calls.
- **Mutating while iterating:** removing from a list inside `for x in xs` skips items. Build a new list.
- **String building:** collect pieces in a list and `"".join` them.
- **Default arguments:** `def dfs(node, seen=set())` shares one set across calls, and across test cases.

## Talk about complexity in Python terms

Name the cost behind the call: "`in` on this list is O(n), so I'll use a set", "slicing `s[1:]` copies, so the
recursion is O(n²) in total", "`heappush` is O(log n)". It shows you know what the line does, not just that it
works.

## Worked example: minimum meeting rooms

**Problem:** given meetings as `(start, end)` pairs, with `end` exclusive, return the fewest rooms so that no two
overlapping meetings share a room. Also return the `k` hours in which the most meetings start, most first, ties
broken by earlier hour.

**Approach:** sort by start time. Keep a min-heap of the end times of rooms in use. For each meeting, if the
room that frees up earliest is free by this start, reuse it (replace its end time); otherwise open a new room.
The heap's size at the end is the answer. O(n log n) time for the sort and the heap, O(n) space.

Save as `meeting_rooms.py`.

```python
import heapq
import sys
from collections import Counter


def min_rooms(meetings):
    """Fewest rooms so that no two overlapping meetings share one.

    meetings: list of (start, end) pairs, end exclusive. O(n log n) time, O(n) space.
    """
    ends = []                                   # min-heap of end times of rooms in use
    for start, end in sorted(meetings):         # by start time
        if ends and ends[0] <= start:           # the earliest-free room is free again
            heapq.heapreplace(ends, end)        # pop and push in one O(log n) step
        else:
            heapq.heappush(ends, end)
    return len(ends)


def busiest(meetings, k):
    """The k busiest start hours, most meetings first, ties by earlier hour."""
    counts = Counter(start for start, _ in meetings)
    return sorted(counts, key=lambda hour: (-counts[hour], hour))[:k]


meetings = [(9, 10), (9, 12), (10, 11), (11, 12), (11, 13), (14, 15)]
print(min_rooms(meetings), min_rooms([]), min_rooms([(1, 2), (2, 3)]))
print(busiest(meetings, 2))

print(-7 // 2, -7 % 2, int(-3.5), round(2.5), round(3.5))
print(2 ** 100, 0.1 + 0.2 == 0.3)
print(sys.getrecursionlimit())
try:
    str(10 ** 5000)
except ValueError as e:
    print("ValueError:", e)
```

Run `python meeting_rooms.py`. Expected output:

```text
3 0 1
[9, 11]
-4 1 -3 2 4
1267650600228229401496703205376 False
1000
ValueError: Exceeds the limit (4300 digits) for integer string conversion; use sys.set_int_max_str_digits() to increase the limit
```

- **First line:** from 11 to 12, the meetings `(9, 12)`, `(11, 12)` and `(11, 13)` all overlap, so 3 rooms.
  Back-to-back meetings `(1, 2)` and `(2, 3)` share one room because `end` is exclusive (`<=`).
- **Second line:** hours 9 and 11 both have two starts; the tuple key puts the earlier hour first.
- **Lines 3 and 4:** the integer and float behaviour from the list above.

**Tests to say aloud:** no meetings, one meeting, all meetings identical, back-to-back meetings, a meeting
nested inside another, unsorted input. State that you assume `start < end` for every meeting, or validate it.

## Practise it

**Practice:** Solve "number of islands" on a grid of `"1"` and `"0"` in under 20 minutes while talking, first
with recursive DFS, then with an iterative BFS using `deque`. Explain why the recursive version can fail on a
large all-land grid, and review your code against the trap list above.

## References
- [Sorting techniques (HOWTO)](https://docs.python.org/3.15/howto/sorting.html)
- [Numeric types: `int`, `float`, `complex` (floor division and modulo)](https://docs.python.org/3.15/library/stdtypes.html#numeric-types-int-float-complex)
- [Integer string conversion length limitation](https://docs.python.org/3.15/library/stdtypes.html#integer-string-conversion-length-limitation)
- [`heapq`](https://docs.python.org/3.15/library/heapq.html)
