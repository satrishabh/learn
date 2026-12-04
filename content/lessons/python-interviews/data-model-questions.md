**Baseline:** Python 3.15 (CPython 3.15.2). **Prerequisites:** Python basics.

Screening calls often open with the data model. The questions sound simple ("what's the difference between `is`
and `==`?"), but each has a precise answer, and the traps show up in real code.

## Names, objects and assignment

Every value in Python is an **object** with an identity, a type and a value. A variable is a **name bound to an
object**. Assignment binds a name; it never copies. After `b = a`, both names refer to one object, so a change
made through `b` is visible through `a`.

Function arguments work the same way. The function's parameter is a new name bound to the caller's object. It can
mutate that object, but rebinding the parameter (`items = []`) doesn't affect the caller. People call this
"pass by object reference" or "pass by assignment". Saying "Python is pass-by-reference" or "pass-by-value"
without that explanation is the classic weak answer.

## `is` versus `==`

- `a is b` checks **identity**: are these the same object? It compares `id(a)` and `id(b)`, and can't be
  overridden.
- `a == b` checks **equality**: it calls `a.__eq__(b)`, which each class defines. The default `__eq__` falls back
  to identity.

Use `is` only for singletons: `x is None`, and sentinel objects you created yourself. Use `==` for values.

**Trap:** `is` on numbers and strings. CPython caches some integers and interns some strings, so `is` can
"work" on small values and fail on others. In CPython 3.14 and earlier the integer cache covers -5 to 256; in 3.15
it covers -5 to 1024. That change is exactly why you must never depend on it. Comparing with a literal, as in
`x is 5`, makes the compiler emit a `SyntaxWarning`.

## Mutable and immutable types

| Immutable | Mutable |
|---|---|
| `int`, `float`, `bool`, `str`, `bytes`, `tuple`, `frozenset`, `frozendict` (3.15) | `list`, `dict`, `set`, `bytearray`, most user-defined classes |

Immutability is **shallow**. A tuple's slots can't be reassigned, but a list inside the tuple can still change.

**Trap:** `t[0] += [2]` when `t = ([1],)`. The `+=` calls `list.__iadd__`, which extends the list in place, and
then tries to store the result back into the tuple, which raises `TypeError`. The list has already changed.

## Hashing

A dict key or set member must be **hashable**: it has a `__hash__` that never changes during its lifetime, and
objects that compare equal have equal hashes. Lookups find the slot with the hash, then confirm with `==`.

- Built-in mutable containers (`list`, `dict`, `set`) are not hashable.
- A tuple is hashable only if all its items are.
- A class that defines `__eq__` without `__hash__` gets `__hash__ = None`, so its instances can't go in a set.
  This stops equal objects having different hashes.
- `frozendict`, new in 3.15, is an immutable mapping. It is hashable when all its keys and values are, and its
  equality ignores insertion order. It isn't a subclass of `dict`.

## The mutable default argument

Default values are evaluated **once**, when the `def` statement runs, not on each call. A default `[]` or `{}` is
one object shared by every call that doesn't pass the argument, so data leaks between calls. The fix is a `None`
default and a new object inside the function. A strong answer names the rule ("defaults are evaluated at
definition time") rather than only the symptom.

## Copying

- **Assignment** copies nothing.
- **Shallow copy** (`copy.copy(x)`, `list(x)`, `x[:]`, `dict(x)`, `x.copy()`): a new outer container whose items
  are the same objects.
- **Deep copy** (`copy.deepcopy(x)`): copies nested objects recursively, and handles cycles with a memo dict.
  It's slower, and may copy more than you meant, such as large shared objects.

A follow-up is often: "How do you build a 3×3 grid?" `[[0] * 3] * 3` repeats one inner list three times (step 4
shows it). Use `[[0] * 3 for _ in range(3)]`.

## Worked example

Save as `data_model_demo.py`.

```python
import copy


def add_tag(tag, tags=[]):          # the default list is created once, at def time
    tags.append(tag)
    return tags


def add_tag_fixed(tag, tags=None):
    if tags is None:
        tags = []                   # a new list on every call
    tags.append(tag)
    return tags


a = [1, 2]
b = a                               # a second name for the same list
c = [1, 2]                          # an equal but separate list
print(a == c, a is c, a is b)
b.append(3)
print(a)

x, y = int("1024"), int("1024")
p, q = int("1025"), int("1025")
print(x is y, p is q, p == q)       # CPython 3.15 caches -5 to 1024; never rely on it

print(add_tag("x"), add_tag("y"))
print(add_tag_fixed("x"), add_tag_fixed("y"))

try:
    {[1, 2]: "list key"}
except TypeError as e:
    print("TypeError:", e)
print(hash((1, 2)) == hash((1, 2)))

grid = [[0, 0], [0, 0]]
shallow = copy.copy(grid)
deep = copy.deepcopy(grid)
grid[0][0] = 9
print(shallow[0][0], deep[0][0])

pair = ([1], "x")
try:
    pair[0] += [2]                  # the list is extended, then the tuple assignment fails
except TypeError as e:
    print("TypeError:", e, pair)

settings = frozendict(debug=False, level=3)
print({settings: "cached"}[frozendict(level=3, debug=False)])
```

Run `python data_model_demo.py`. Expected output:

```text
True False True
[1, 2, 3]
True False True
['x', 'y'] ['x', 'y']
['x'] ['y']
TypeError: cannot use 'list' as a dict key (unhashable type: 'list')
True
9 0
TypeError: 'tuple' object does not support item assignment ([1, 2], 'x')
cached
```

- **Third line:** on CPython 3.14 or earlier, the same code with 1024 prints `False` for the first value, because
  the cache stopped at 256. The `int("...")` calls build the numbers at run time, so the compiler can't merge them.
- **Fourth line:** both calls return the **same** shared default list, which by then holds both tags.
- **Ninth line:** the tuple assignment failed, but the list inside it was already extended.
- **Last line:** `frozendict` exists only in 3.15 and later. The two keys are equal, in a different order.

## Interview questions

These answers were run on CPython 3.15.2.

**Q: `[]` is falsy. Is `[] == False` true?**
No. Truthiness and equality are different questions: `bool([])` is `False` and `not []` is `True`, but `[] == False`
is `False`. `if x:` calls `__bool__`, or `__len__` if there's no `__bool__`, so a class with `__len__` returning `0`
is falsy. Write `if not items:` for "empty", never `== False`.

**Q: What do `round(2.5)` and `round(3.5)` return?**
`2` and `4`. `round` uses round-half-to-even (banker's rounding), so `round(-2.5)` is `-2`. With digits it works on the
binary value: `round(0.125, 2)` is `0.12` and `round(0.375, 2)` is `0.38`, ties both resolved to the even digit. For
half-up rounding of money, use `Decimal("2.5").quantize(Decimal("1"), rounding=ROUND_HALF_UP)`, which gives `3`.

**Q: What is `{1: "a", True: "b", 1.0: "c"}`?**
`{1: 'c'}`. `bool` is a subclass of `int`, so `True == 1 == 1.0` and they hash the same: they're one key. The dict keeps
the first key object it saw and the last value. That's also why `True + True` is `2`.

**Q: `x = float("nan")`. Why is `x == x` false but `x in [x]` true?**
NaN is not equal to anything, itself included. But containment checks identity before equality (`is`, then `==`), so
the same NaN object is found. A different NaN isn't: `float("nan") in [float("nan")]` is `False`. Use `math.isnan` to
test for NaN.

**Q: What does `False == False in [False]` evaluate to?**
`True`, but not for the reason it looks. `==` and `in` are both comparison operators, so they chain:
`False == False and False in [False]`. With brackets, `(False == False) in [False]` is `True in [False]`, which is
`False`. The same chaining makes `1 < 3 > 2` true.

**Q: What does `__slots__` do, and what does it cost?**
It replaces the per-instance `__dict__` with fixed slots, which saves memory for many small objects. Instances can't
gain new attributes: `p.z = 3` raised `AttributeError: 'P' object has no attribute 'z' and no __dict__ for setting new
attributes`. Every class in the hierarchy must declare `__slots__` for the saving to hold.

## Practise it

**Practice:** Explain each line of the output aloud. Then write a `Point` class with `x` and `y` that defines only
`__eq__`, try to put one in a `set`, and explain the error. Fix it by adding `__hash__` over the same fields, or by
making `Point` a frozen dataclass, and say why the fields must not change while the object is in the set.

## References
- [Data model: objects, values and types](https://docs.python.org/3.15/reference/datamodel.html#objects-values-and-types)
- [Function definitions: default values are evaluated once](https://docs.python.org/3.15/reference/compound_stmts.html#function-definitions)
- [`copy`: shallow and deep copy operations](https://docs.python.org/3.15/library/copy.html)
- [Integer objects (the small integer cache)](https://docs.python.org/3.15/c-api/long.html)
