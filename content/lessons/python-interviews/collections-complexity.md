**Baseline:** Python 3.15 (CPython 3.15.2). **Prerequisites:** lists, dicts, sets and tuples.

"Why is checking membership in a set faster than in a list?" is one of the most common Python screening
questions. Know how each built-in is stored, what each operation costs, and which `collections` type to reach for.

## How the built-ins are stored

- **`list`**: a dynamic array of references to objects. It over-allocates when it grows, so appending is O(1)
  amortised. Inserting or deleting anywhere but the end shifts every later item.
- **`tuple`**: a fixed-size array of references. It can't grow, so it carries no spare capacity.
- **`dict`**: a hash table. In CPython, a small index table points into a dense array of entries kept in
  insertion order. **Insertion order is a language guarantee since Python 3.7.** The table resizes as it fills.
- **`set`**: a hash table of keys with no values. It has **no** order guarantee, so don't rely on the order you
  see when you print one.

## What each operation costs

| Operation | `list` | `dict` / `set` |
|---|---|---|
| `x in c` | O(n) | O(1) average |
| Get by index or key | O(1) | O(1) average |
| Append, or add a key | O(1) amortised | O(1) average |
| Insert or delete at the front | O(n) | n/a |
| `pop()` from the end | O(1) | n/a |
| Sort | O(n log n), stable | n/a |

"Average" matters. Hash tables are O(1) only when hashes spread well. If many keys collide, lookups degrade
towards O(n).

**Follow-ups to expect:**
- **Strings in a loop:** `s += piece` in a loop can be quadratic, because strings are immutable. Collect the
  pieces in a list and call `"".join(pieces)` once.
- **Changing a dict while iterating** over it raises `RuntimeError: dictionary changed size during iteration`.
  Iterate over `list(d)` or build a new dict.
- **De-duplicating with order:** `list(dict.fromkeys(items))` keeps first-seen order. `list(set(items))` doesn't.
- **Merging dicts:** `a | b` (3.9+) returns a new dict, and `b`'s values win on duplicate keys.

## The `collections` module

| Type | Use it for | Note |
|---|---|---|
| `deque` | Queues, sliding windows, BFS | O(1) append and pop at both ends; `maxlen` keeps the last N; indexing the middle is O(n) |
| `Counter` | Counting hashable items | `most_common(k)`; arithmetic between counters; missing keys read as 0 |
| `defaultdict` | Grouping (`defaultdict(list)`) | `d[key]` on a missing key calls the factory **and inserts the key**, even if you only read it. `d.get(key)` doesn't |
| `OrderedDict` | LRU caches, order-sensitive equality | `move_to_end`, `popitem(last=False)`; two `OrderedDict`s compare equal only in the same order |
| `namedtuple` | Lightweight immutable records | A tuple subclass with field names. A frozen dataclass is often clearer |
| `ChainMap` | Layered lookups (CLI args over env over defaults) | Searches the mappings in order; writes go to the first |

**Trap:** `list.pop(0)` in a BFS loop is O(n) per call. Use `deque.popleft()`.

## `heapq` and `bisect`

- **`heapq`** keeps a binary min-heap inside a plain list. `heappush` and `heappop` are O(log n), `heapify` is
  O(n), and `heap[0]` is always the smallest item. For a max-heap, push negated keys, or use the max-heap
  functions that 3.14 added (`heapify_max`, `heappush_max`, `heappop_max`). `nlargest(k, items)` and
  `nsmallest` suit small `k`. Tuples compare item by item, so `(priority, task)` works as long as two equal
  priorities never have to compare uncomparable tasks; add a counter as a tie-breaker when they might.
- **`bisect`** does binary search on a sorted list in O(log n). `bisect_left` returns the first position where
  the value could go, `bisect_right` the position after any equal items, and both accept `key=` since 3.10.
  `insort` finds the position in O(log n) but still inserts in O(n), because the list must shift.

## Worked example

Save as `collections_demo.py`.

```python
import bisect
import heapq
from collections import Counter, OrderedDict, defaultdict, deque

grid = [[0] * 3] * 2                # two references to ONE inner list
grid[0][0] = 1
safe = [[0] * 3 for _ in range(2)]  # two separate inner lists
safe[0][0] = 1
print(grid, safe)

emails = ["b@x.io", "a@x.io", "b@x.io", "c@x.io", "a@x.io"]
print(list(dict.fromkeys(emails)))  # de-duplicate, keeping first-seen order

print({"a": 1, "b": 2} == {"b": 2, "a": 1},
      OrderedDict(a=1, b=2) == OrderedDict(b=2, a=1))

words = "the cat and the hat and the bat".split()
print(Counter(words).most_common(2))

by_letter = defaultdict(list)
for w in words:
    by_letter[w[0]].append(w)
print(dict(by_letter))

recent = deque(maxlen=3)            # O(1) at both ends; drops the oldest when full
for page in ["home", "cart", "pay", "done"]:
    recent.append(page)
print(recent)

tasks = [(3, "email"), (1, "deploy"), (2, "review")]
heapq.heapify(tasks)                # O(n); the smallest item is always tasks[0]
print(heapq.heappop(tasks), tasks[0], heapq.nlargest(1, tasks))

scores = [10, 20, 20, 30]
print(bisect.bisect_left(scores, 20), bisect.bisect_right(scores, 20))
bisect.insort(scores, 25)
print(scores)
```

Run `python collections_demo.py`. Expected output:

```text
[[1, 0, 0], [1, 0, 0]] [[1, 0, 0], [0, 0, 0]]
['b@x.io', 'a@x.io', 'c@x.io']
True False
[('the', 3), ('and', 2)]
{'t': ['the', 'the', 'the'], 'c': ['cat'], 'a': ['and', 'and'], 'h': ['hat'], 'b': ['bat']}
deque(['cart', 'pay', 'done'], maxlen=3)
(1, 'deploy') (2, 'review') [(3, 'email')]
1 3
[10, 20, 20, 25, 30]
```

- **First line:** `* 2` copied the reference to one inner list, so changing one row changed both.
- **Third line:** plain dicts compare equal regardless of order; `OrderedDict`s don't.
- **Fifth line:** the dict keeps insertion order, so the groups appear in first-seen order.

## Interview questions

These answers were run on CPython 3.15.2.

**Q: Sort people by age, oldest first, and by name within the same age.**
`sorted(people, key=lambda p: (-p.age, p.name))` gave `[('meera', 30), ('ravi', 30), ('asha', 25), ('ben', 25)]`.
When a key can't be negated (strings descending), use stability instead: sort by the secondary key first, then by
the primary key with `reverse=True`. Python's sort is stable, so the second sort keeps the name order within each
age, and the result was the same.

**Q: What is `Counter(apples=1, pears=4) - Counter(apples=3, pears=1)`?**
`Counter({'pears': 3})`: the `-` operator drops counts that end at zero or below, so `apples` disappears.
`c.subtract(other)` keeps them, leaving `Counter({'pears': 3, 'apples': -2})`. Use `-` for "what's left" and
`subtract` when a negative balance is meaningful.

**Q: What does `x = items.sort()` put in `x`?**
`None`. `list.sort()` sorts in place and returns `None`, the convention for methods that mutate. `sorted(items)`
returns a new list and works on any iterable.

**Q: Why is `value in d.values()` slow when `key in d` is fast?**
`in d` checks keys with a hash lookup. `d.values()` has no index, so it's a linear scan. On a 100,000-entry dict,
1,000 key lookups took 0.05 ms and 1,000 scans for the last value about 1.8 seconds. Keep a reverse dict (or a set
of values) if you look up by value often.

**Q: You save `keys = d.keys()` and then add a key to `d`. What does `keys` show?**
The new key too: `dict_keys(['a', 'b', 'c'])`. `keys()`, `values()` and `items()` return live **views**, not copies.
Take `list(d)` when you need a snapshot, for example to change the dict while looping over its keys.

**Q: Why did a set of strings print in a different order on each run?**
String hashes are randomised per process (`sys.flags.hash_randomization` is `1`), to resist hash-flooding attacks,
so three runs printed `{'fig', 'apple', 'kiwi', 'pear'}` in three orders. Small integers hash to themselves, so
`{3, 1, 2}` often prints as `{1, 2, 3}`, but that's a coincidence: `{100, 3, 50}` printed as `{50, 3, 100}`. Sort
when order matters.

## Practise it

**Practice:** Build an LRU cache with capacity 3 on `OrderedDict`, using `move_to_end` on every read and
`popitem(last=False)` to evict. State the cost of `get` and `put`. Then explain when `functools.lru_cache` would
do the job instead, and what it can't do.

## References
- [`collections`: container datatypes](https://docs.python.org/3.15/library/collections.html)
- [`heapq`: heap queue algorithm](https://docs.python.org/3.15/library/heapq.html)
- [`bisect`: array bisection algorithm](https://docs.python.org/3.15/library/bisect.html)
- [Time complexity of operations on built-in types](https://docs.python.org/3.15/builtins/time-complexity.html)
