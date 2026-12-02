**Baseline:** Python 3.15 (CPython 3.15.2). **Who this is for:** developers preparing for a Python interview for
a backend, data or platform role, at junior to senior level.

## What a Python interview checks

Most Python interview loops combine some of these rounds:

| Round | What it tests | Lessons in this track |
|---|---|---|
| Screening call | The data model, functions and scope, the built-in collections | Steps 2 to 4 |
| Language deep dive | Generators, classes, exceptions and context managers | Steps 5 to 7 |
| Concurrency | The GIL, threads, processes and `asyncio`, and when each helps | Step 8 |
| Coding round | Solving a problem in clean, correct, idiomatic Python | Step 9, and the Coding Interviews track |
| Engineering practice | Tests, type hints, packaging and how you work in a team's codebase | Step 10 |

Python is easy to start and easy to fake. The interviewer is checking whether you know **what the interpreter
actually does**: when an object is shared, when a name is looked up, when a generator runs, and what the GIL does
and does not protect. That knowledge is what stops you writing bugs you can't see.

## Know which Python you are talking about

Python 2 reached end of life on 1 January 2020. Any answer about Python 2 behaviour (`print` statements,
`xrange`, byte strings by default) is history, so say so if you mention it.

A new Python 3 version comes out every October. Since 3.13, each version gets two years of bug fixes and then
three years of security fixes. In December 2026 the supported versions are 3.11 to 3.15.

| Version | Changes interviewers still ask about |
|---|---|
| 3.8 | The walrus operator `:=`, positional-only parameters (`/`) |
| 3.9 | `dict` union with `\|`, built-in generics such as `list[int]` |
| 3.10 | Structural pattern matching (`match`), `X \| Y` in type hints |
| 3.11 | A much faster interpreter, exception groups and `except*`, `tomllib` |
| 3.12 | Type parameter syntax (`def first[T](items: list[T]) -> T`), the `type` statement |
| 3.13 | An experimental free-threaded build (no GIL), a new interactive shell |
| 3.14 | Free-threaded build officially supported but optional, deferred evaluation of annotations, template strings |
| 3.15 | `frozendict`, explicit lazy imports, `*` unpacking in comprehensions, UTF-8 as the default encoding |

When a detail depends on the version or on CPython, say so: "Since 3.7, dicts keep insertion order as a language
guarantee", or "CPython caches small integers, but that's an implementation detail I wouldn't rely on".

## A structure for every answer

Use four short moves, and stop when the question is answered:

1. **Define it in one sentence.** Say what the thing is or does.
2. **Show it.** Give a tiny example, a line of code, or what you would type in the REPL.
3. **Give the trade-off or trap.** When would you not use it? What goes wrong?
4. **Connect it to experience.** Mention a real bug, a measurement or a design choice, if you have one. If you
   don't, describe how you would verify it.

### Weak and strong answers to the same question

**Question:** "What is the difference between a list and a tuple?"

**Weak:** "A tuple is immutable and a list is mutable."

**Strong:** "A list is a mutable sequence: you can append, remove and assign items. A tuple is an immutable
sequence: once built, its slots always point to the same objects. Because of that a tuple can be hashed, as long
as everything inside it is hashable, so it can be a dict key or a set member, and a list can't. Immutability is
shallow, though: a tuple holding a list can still change through that list, and then it isn't hashable. I use a
tuple for a fixed record, like a `(lat, lon)` pair or a composite dict key, and a list for a collection that
grows. When a record has named fields, a `NamedTuple` or a frozen dataclass reads better than index numbers."

The strong answer is longer, but every sentence carries a fact, a reason or evidence.

## Python-specific habits that score well

- **Say "name" and "object".** Python variables are names bound to objects. "Assignment never copies" explains
  half of the data-model questions.
- **Name the cost.** "`x in my_list` is O(n); `x in my_set` is O(1) on average" shows you know what the call does.
- **Prefer the standard library.** `collections.Counter`, `itertools`, `functools.cache` and `dataclasses` show
  fluency. Writing them by hand in an interview, when you are allowed to import them, wastes time.
- **Separate language from implementation.** The language reference says what Python guarantees. CPython is one
  implementation; PyPy is another. The GIL, reference counting and the small-integer cache are CPython details.

## When you don't know

Say what you do know, reason from it, and say how you would check. For example: "I haven't used `__init_subclass__`,
but the name suggests a hook that runs when a class is subclassed. I'd confirm it in the data model chapter of the
language reference and try it in the REPL." Interviewers reward honest reasoning far more than a confident guess
that turns out wrong.

## Practise it

**Practice:** Answer these three questions aloud, using the four moves, in under two minutes each. Record
yourself and check that each answer has a definition, an example and a trade-off.

1. Why is a default value of `[]` for a function parameter a bug?
2. When would you use a generator instead of a list?
3. Does the GIL make your code thread-safe?

## References
- [Status of Python versions (Python Developer's Guide)](https://devguide.python.org/versions/)
- [PEP 602: annual release cycle for Python](https://peps.python.org/pep-0602/)
- [What's new in Python 3.15](https://docs.python.org/3.15/whatsnew/3.15.html)
