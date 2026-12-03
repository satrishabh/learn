**Baseline:** Python 3.12 or later (tested with CPython 3.15), standard library only. **Prerequisites:** Python 3 and a terminal. You know what a variable and a loop are in some language.

## What you will learn
You will use Python's four built-in collections, build new collections with comprehensions, and format output with f-strings.

## Four collections, four jobs
- A **list** such as `["python", "go"]` is an ordered, mutable sequence that allows duplicates.
- A **dict** such as `{"python": 3}` maps keys to values, with fast lookup by key. Assigning to a missing key adds it: `skills["rust"] = 0` adds the key `rust` with value 0. Reading a missing key with `skills["java"]` raises `KeyError`, so use `skills.get("java", 0)` when absence is normal. Dicts keep insertion order.
- A **set** such as `{"python", "go"}` holds unique items and answers `"go" in tools` quickly. It has no guaranteed order.
- A **tuple** such as `(3, 4)` is an ordered, immutable sequence. Use it for a fixed group of values and unpack it with `x, y = point`.

Only hashable values, such as strings, numbers and tuples of them, can be dict keys or set members. A list is mutable, so it cannot be a key.

## Comprehensions and f-strings
A list comprehension builds a list from any iterable in one expression: `[expression for item in iterable if condition]`. The condition is optional. Dict and set comprehensions use braces, as in `{name: len(name) for name in tools}`. Use a comprehension to build one collection from another, and a normal loop when the body has side effects or several steps.

An f-string evaluates expressions inside braces: `f"x={x}"` gives `x=3`.

## Worked example
Save as `skills.py` and run `python skills.py`:

```python
skills = {"python": 3, "go": 1}
skills["rust"] = 0
advanced = [name for name, lvl in skills.items() if lvl >= 2]
print(advanced)

languages = ["python", "go", "rust", "go"]
unique = set(languages)
point = (3, 4)
x, y = point
lengths = {name: len(name) for name in unique}

print(len(languages), len(unique))
print(f"x={x}, y={y}")
print(sorted(lengths.items()))
print(f"{'go' in unique} {skills.get('java', 0)}")
```

Expected output:

```text
['python']
4 3
x=3, y=4
[('go', 2), ('python', 6), ('rust', 4)]
True 0
```

`advanced` contains `["python"]`. The comprehension walks `skills.items()`, keeps each name whose level is 2 or more, and builds a list of names, not a dict. `go` has level 1 and the new key `rust` has 0, so neither passes. The set drops the duplicate `go`, and `sorted` gives a fixed order.

## Practice and self-review
- Change the condition to `lvl >= 1`. Predict the output first.
- Replace `skills.get('java', 0)` with `skills['java']`. What error do you get?
- Write a dict comprehension that maps each skill to `"advanced"` or `"learning"`.
- Try `{["a"]: 1}` and explain the error.

## References
- [Data structures](https://docs.python.org/3/tutorial/datastructures.html)
- [Input and output](https://docs.python.org/3/tutorial/inputoutput.html)
