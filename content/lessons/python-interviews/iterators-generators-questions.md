**Baseline:** Python 3.15 (CPython 3.15.2). **Prerequisites:** `for` loops, functions, list comprehensions.

Generators are where Python interviews separate people who use the language from people who understand it. Expect
"what's the difference between an iterable and an iterator?", "why would you use a generator?" and a puzzle where
a generator gives an empty result the second time.

## Iterables and iterators

- An **iterable** is anything you can loop over. It has `__iter__`, which returns an iterator. Lists, dicts,
  strings, files and ranges are iterables.
- An **iterator** produces values one at a time. It has `__next__`, which returns the next value or raises
  `StopIteration`, and an `__iter__` that returns itself.

A `for` loop calls `iter(obj)` once, then `next()` until `StopIteration`. The key consequence: an **iterator is
single-pass**. A list gives you a fresh iterator every time you loop over it; a generator or a file object is its
own iterator, so a second loop over it gets nothing.

## Generators

A function that contains `yield` returns a **generator** when called. Its body doesn't run yet.

- Each `next()` runs the body until the next `yield`, hands out that value and **pauses**, keeping its local
  variables.
- When the body finishes, the generator raises `StopIteration`. A `return value` inside a generator becomes
  `StopIteration.value`, which `yield from` passes to its caller.
- `yield from other` delegates to another iterable or generator, so you don't need a loop that re-yields.
- `gen.close()` raises `GeneratorExit` at the paused `yield`, so `finally` blocks and `with` blocks inside the
  generator run. Abandoned generators are closed when they're garbage-collected, but don't rely on the timing.
- Since 3.7 (PEP 479), a `StopIteration` that escapes inside a generator body is turned into `RuntimeError`, so
  a stray `next()` can't silently end the generator early.

**Why use one?** Memory and laziness. A generator pipeline that reads a 10 GB log file line by line, filters and
parses it keeps one line in memory at a time. It also stops early: `next(x for x in rows if x.bad)` reads only as
far as the first match.

**When not to:** when you need `len()`, indexing, or more than one pass. Materialise it with `list()` once.

## Comprehensions and generator expressions

- `[f(x) for x in xs]` builds a list now. `(f(x) for x in xs)` builds a generator that computes values on demand.
  As the only argument to a call, the parentheses can be dropped: `sum(x * x for x in xs)`.
- Set and dict comprehensions exist: `{x % 3 for x in xs}`, `{k: v for k, v in pairs}`.
- The loop variable of a comprehension doesn't leak into the surrounding scope (it did in Python 2).
- Since 3.15, comprehensions can unpack: `[*row for row in rows]` flattens one level, and
  `{**d for d in dicts}` merges dicts.

**Trap:** a generator expression evaluates its **first** `for` iterable immediately and everything else lazily.
`g = (x for x in data)` followed by `data = other` still iterates the old list. But `data.append(4)` before
consuming `g` is seen, because the list itself is iterated lazily.

**Readability:** one `for` and one `if` is fine. Two nested `for`s are acceptable. Beyond that, write a loop or a
generator function with a name.

## `itertools` worth knowing

| Function | Does | Example use |
|---|---|---|
| `count`, `cycle`, `repeat` | Infinite iterators | Ids, round-robin |
| `islice(it, n)` | Takes the first n (or a slice) lazily | First page of an infinite stream |
| `chain(a, b)`, `chain.from_iterable` | Concatenates iterables | Flattening one level |
| `groupby(it, key)` | Groups **consecutive** equal keys | Runs in sorted data |
| `pairwise(it)` (3.10) | Overlapping pairs | Differences between neighbours |
| `batched(it, n)` (3.12) | Tuples of up to n items | Sending rows in chunks |
| `accumulate`, `product`, `permutations`, `combinations` | Running totals and combinatorics | Prefix sums, brute-force search |

**Trap:** `groupby` doesn't sort. On unsorted data, the same key appears in several groups. Sort by the same key
first, or use a `defaultdict(list)`.

## Generator pitfalls interviewers like

- **Consumed twice:** passing a generator to two functions gives the second one nothing.
- **`in` consumes:** `2 in gen` advances the generator past the 2.
- **Always truthy:** `if gen:` is true even for an empty generator. Check with `next(gen, sentinel)`.
- **Late errors:** an exception inside a generator appears where it is **consumed**, which may be far from where
  it was created. The traceback still shows the generator's line.

## Worked example

Save as `generators_demo.py`.

```python
import itertools


class Countdown:
    """An iterable: each call to iter() returns a fresh iterator."""

    def __init__(self, start):
        self.start = start

    def __iter__(self):
        n = self.start
        while n > 0:
            yield n
            n -= 1


def read_records(lines):
    print("  opening")
    try:
        for line in lines:
            yield line.strip().upper()
    finally:
        print("  closing")         # runs when the generator finishes or is closed


squares = (n * n for n in range(4))
print(sum(squares), sum(squares))  # a generator can be consumed only once

countdown = Countdown(3)
print(list(countdown), list(countdown))

records = read_records(["a\n", "b\n", "c\n"])
print("created, nothing has run yet")
print(next(records))
records.close()                     # raises GeneratorExit inside, so finally runs

evens = (n for n in itertools.count() if n % 2 == 0)
print(list(itertools.islice(evens, 4)))

pets = ["cat", "dog", "cow", "cod"]
print([(k, len(list(g))) for k, g in itertools.groupby(pets, key=lambda s: s[0])])
print([(k, len(list(g))) for k, g in itertools.groupby(sorted(pets), key=lambda s: s[0])])

source = [1, 2, 3]
lazy = (x * 10 for x in source)
source.append(4)                    # the list is iterated lazily, so 4 is seen
print(list(lazy))

batches = [[1, 2], [3], [4, 5]]
print([*batch for batch in batches], list(itertools.batched(range(5), 2)))
```

Run `python generators_demo.py`. Expected output:

```text
14 0
[3, 2, 1] [3, 2, 1]
created, nothing has run yet
  opening
A
  closing
[0, 2, 4, 6]
[('c', 1), ('d', 1), ('c', 2)]
[('c', 3), ('d', 1)]
[10, 20, 30, 40]
[1, 2, 3, 4, 5] [(0, 1), (2, 3), (4,)]
```

- **First line:** the second `sum` gets an exhausted generator.
- **Second line:** `Countdown` is an iterable whose `__iter__` is a generator function, so each loop starts fresh.
- **Lines 3 to 6:** "opening" prints only at the first `next()`, and `close()` runs the `finally` block.
- **Lines 8 and 9:** without sorting, `groupby` splits the "c" words into two groups.
- **Last line:** `[*batch for batch in batches]` needs Python 3.15. On older versions, write
  `[x for batch in batches for x in batch]`.

## Interview questions

These answers were run on CPython 3.15.2.

**Q: Why does `gen.send(10)` fail on a generator you just created?**
`TypeError: can't send non-None value to a just-started generator`. The body hasn't reached a `yield` yet, so there
is nowhere for the value to arrive. Prime it with `next(gen)` (or `gen.send(None)`) first; a running-average
generator then returned `10.0` and `15.0` for `send(10)` and `send(20)`.

**Q: What does `zip([1, 2, 3], "ab")` do with the extra item?**
It drops it silently: `[(1, 'a'), (2, 'b')]`. Since 3.10, `zip(..., strict=True)` raises
`ValueError: zip() argument 2 is shorter than argument 1`, which catches mismatched inputs. `itertools.zip_longest`
pads instead.

**Q: How do you read a file in fixed-size chunks without a `while True` loop?**
`iter(callable, sentinel)` calls the function until it returns the sentinel: `iter(lambda: f.read(3), b"")` gave
`[b'abc', b'def', b'gh']` for 8 bytes. It's the standard idiom for "call until empty".

**Q: `itertools.batched("abcde", 2)` leaves a short last batch. How do you make that an error?**
By default you get `[('a', 'b'), ('c', 'd'), ('e',)]`. Since 3.13, `batched(..., strict=True)` raises
`ValueError: batched(): incomplete batch`, for when every batch must be full, such as fixed-size records.

**Q: Is a `range` an iterator?**
No. `next(range(3))` raises `TypeError: 'range' object is not an iterator`. A range is a lazy **sequence**: you can
loop over it any number of times, and it supports `len`, indexing and an O(1) `in` for integers.
`10**11 in range(10**12)` took a few microseconds, and `len(range(0, 10**12, 7))` is computed, not counted.

**Q: A class's `__iter__` returns `self`. What breaks?**
The object becomes single-pass: a `Batch` with `__next__` gave `[1, 2]` the first time and `[]` the second. A
container should return a **new** iterator from `__iter__` each time; writing it as a generator
(`def __iter__(self): yield from self.items`) does that, and the second pass gave `[1, 2]` again.

## Practise it

**Practice:** Write a generator pipeline over a log file: `read_lines(path)` yields stripped lines,
`parse(lines)` yields `(level, message)` tuples, and `errors(records)` yields only `ERROR` records. Take the
first five errors with `islice`, and explain why the file is never fully read into memory, and what happens to
the open file if you stop early.

## References
- [Glossary: iterable, iterator and generator](https://docs.python.org/3.15/glossary.html#term-iterator)
- [Yield expressions](https://docs.python.org/3.15/reference/expressions.html#yield-expressions)
- [`itertools`: functions creating iterators](https://docs.python.org/3.15/library/itertools.html)
- [PEP 479: change `StopIteration` handling inside generators](https://peps.python.org/pep-0479/)
- [PEP 798: unpacking in comprehensions](https://peps.python.org/pep-0798/)
