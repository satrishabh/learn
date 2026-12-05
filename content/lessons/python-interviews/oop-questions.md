**Baseline:** Python 3.15 (CPython 3.15.2). **Prerequisites:** defining classes and methods.

Python OOP questions are less about patterns and more about the **data model**: which special methods a class
defines, how attribute lookup works, and what `super()` really calls. Expect "what does a dataclass give you?",
"what is the MRO?" and "ABC or Protocol?".

## Special ("dunder") methods

Python's syntax calls methods on your objects: `len(x)` calls `x.__len__()`, `a + b` calls `a.__add__(b)`,
`x[k]` calls `x.__getitem__(k)`, `with x:` calls `__enter__` and `__exit__`.

| Method | Called by | Remember |
|---|---|---|
| `__repr__` | `repr()`, the REPL, containers | Unambiguous, for developers. Ideally looks like code that rebuilds the object |
| `__str__` | `str()`, `print`, f-strings | Readable, for users. Falls back to `__repr__` |
| `__eq__`, `__hash__` | `==`, dicts and sets | Defining `__eq__` alone sets `__hash__` to `None` |
| `__lt__` and friends | `<`, `sorted` | `functools.total_ordering` fills in the rest from `__eq__` and one of them |
| `__iter__`, `__len__`, `__contains__` | `for`, `len`, `in` | `in` falls back to iterating if `__contains__` is missing |
| `__call__` | `obj()` | Makes an instance behave like a function |

**Trap:** when a binary method gets an operand type it doesn't support, it should **return** `NotImplemented`,
not raise. Python then tries the other operand's reflected method (`__radd__`, or `__eq__` the other way round).
If both decline, `+` raises `TypeError`, and `==` falls back to comparing identity.

**Follow-up:** `__new__` creates the instance and `__init__` initialises it. You override `__new__` only for
immutable subclasses (of `int`, `str`, `tuple`) or for controlling instance creation.

## Attributes, properties and methods

- **Class attributes** are shared by all instances. A mutable class attribute (`items = []` in the class body) is
  shared state, the same bug as a mutable default argument. Initialise per-instance state in `__init__`.
- **`@property`** turns a method into a computed attribute. Start with a plain public attribute; when you later
  need validation or a derived value, a property keeps the same `obj.balance` syntax for callers. That's why
  Python code rarely needs getters and setters.
- **`@classmethod`** gets the class, and is the idiom for alternative constructors (`Date.from_iso("...")`).
  **`@staticmethod`** gets neither the instance nor the class; it's a function kept in the class's namespace.
- **Privacy is a convention.** `_name` means "internal". `__name` triggers **name mangling** to `_Class__name`,
  which avoids clashes in subclasses but isn't security.

## Dataclasses

`@dataclass` generates `__init__`, `__repr__` and `__eq__` from the annotated fields.

- `frozen=True`: assigning a field raises `FrozenInstanceError`, and the class gets a `__hash__`, so instances
  can be dict keys.
- `order=True`: generates `<`, `<=`, `>`, `>=`, comparing fields as a tuple in definition order.
- `slots=True` (3.10+): generates `__slots__`. `kw_only=True` (3.10+): fields must be passed by keyword.
- A mutable default such as `tags: list = []` raises `ValueError` at class creation. Use
  `field(default_factory=list)`.
- `field(compare=False)` leaves a field out of equality, ordering and the hash.

Frozen is shallow: a frozen dataclass holding a list can still have that list changed.

## `__slots__`

Declaring `__slots__ = ("x", "y")` stores attributes in fixed slots instead of a per-instance `__dict__`. It
saves memory when you create millions of instances, and assigning an attribute that isn't listed raises
`AttributeError`, which catches typos. The costs: no dynamic attributes, and with inheritance every class in the
chain needs its own `__slots__` for the saving to hold.

## MRO and `super()`

With multiple inheritance, Python orders the classes with **C3 linearisation**, the **method resolution order**
(MRO), visible as `Cls.__mro__`. It keeps each class before its parents and respects the order of the bases.

`super()` doesn't mean "my parent". It means "the **next class in the MRO of the instance's type**". In a diamond
(`Repo(Audit, Cache)`, both subclassing `Base`), `Audit`'s `super().save()` calls `Cache.save`, not `Base.save`.
That's what lets every class run exactly once, as long as **every** class calls `super()` with compatible
arguments. This is called cooperative multiple inheritance. Mixins rely on it.

## ABCs and Protocols

- **Abstract base class** (`abc.ABC` with `@abstractmethod`): nominal typing. Subclasses must inherit from it,
  and a class with unimplemented abstract methods can't be instantiated. `collections.abc` provides `Iterable`,
  `Mapping` and more, some with mixin methods for free.
- **Protocol** (`typing.Protocol`, PEP 544): structural typing, checked by type checkers. Any class with the
  right methods matches, without inheriting. This is "duck typing" made checkable.
  `@runtime_checkable` allows `isinstance`, but it checks only that the methods **exist**, not their signatures.

Good answer: "I use a Protocol to describe what a function needs from its argument, especially for third-party
classes I can't change. I use an ABC when I want to share code and force subclasses to implement a contract."

Prefer **composition** to deep inheritance in Python too: hold a collaborator and call it, rather than
subclassing a concrete class you don't control.

## Worked example

Save as `oop_demo.py`.

```python
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Protocol, runtime_checkable


class Point:
    def __init__(self, x, y):
        self.x, self.y = x, y

    def __eq__(self, other):
        if not isinstance(other, Point):
            return NotImplemented
        return (self.x, self.y) == (other.x, other.y)


@dataclass(frozen=True, slots=True, order=True)
class Version:
    major: int
    minor: int = 0
    tags: tuple = field(default=(), compare=False)


class Account:
    def __init__(self, balance):
        self.balance = balance       # goes through the property setter

    @property
    def balance(self):
        return self._balance

    @balance.setter
    def balance(self, value):
        if value < 0:
            raise ValueError("balance cannot be negative")
        self._balance = value


class Base:
    def save(self):
        return ["Base"]


class Audit(Base):
    def save(self):
        return ["Audit"] + super().save()


class Cache(Base):
    def save(self):
        return ["Cache"] + super().save()


class Repo(Audit, Cache):
    def save(self):
        return ["Repo"] + super().save()


class Shape(ABC):
    @abstractmethod
    def area(self): ...


@runtime_checkable
class Closeable(Protocol):
    def close(self) -> None: ...


class File:                          # no inheritance from Closeable needed
    def close(self) -> None:
        pass


print(Point(1, 2) == Point(1, 2), Point.__hash__)
print(sorted([Version(1, 10), Version(1, 2), Version(0, 9)]))
print(Version(2, tags=("lts",)) == Version(2), hash(Version(2)) == hash(Version(2, 0)))
try:
    Version(1).major = 2
except AttributeError as e:
    print(type(e).__name__, e)

try:
    Account(-5)
except ValueError as e:
    print("ValueError:", e)

print(Repo().save())
print([cls.__name__ for cls in Repo.__mro__])

try:
    Shape()
except TypeError as e:
    print("TypeError:", e)
print(isinstance(File(), Closeable), isinstance(42, Closeable))
```

Run `python oop_demo.py`. Expected output:

```text
True None
[Version(major=0, minor=9, tags=()), Version(major=1, minor=2, tags=()), Version(major=1, minor=10, tags=())]
True True
FrozenInstanceError cannot assign to field 'major'
ValueError: balance cannot be negative
['Repo', 'Audit', 'Cache', 'Base']
['Repo', 'Audit', 'Cache', 'Base', 'object']
TypeError: Can't instantiate abstract class Shape without an implementation for abstract method 'area'
True False
```

- **First line:** `Point` defines `__eq__` only, so its `__hash__` is `None` and it can't go in a set.
- **Second line:** `order=True` compares `(major, minor)` as numbers, so 1.10 sorts after 1.2, unlike strings.
- **Third line:** `tags` has `compare=False`, so it doesn't affect equality.
- **Fourth line:** `FrozenInstanceError` is a subclass of `AttributeError`.
- **Sixth line:** `Base.save` ran once, after both mixins, because each `super()` followed the MRO.

## Interview questions

These answers were run on CPython 3.15.2.

**Q: A class has `count = 0`. After `a.count += 1`, what are `a.count`, `b.count` and `Counter.count`?**
`1`, `0` and `0`. `a.count += 1` reads the class attribute, then **assigns** the result on the instance, creating
an instance attribute that shadows the class one (`"count" in vars(a)` is `True`). To change shared state, assign
`Counter.count += 1` or `type(self).count += 1`.

**Q: How can a base class register every subclass automatically?**
With `__init_subclass__`, which runs when a subclass is created. Class keyword arguments are passed to it, so
`class Csv(Plugin, name="csv")` let `Plugin` build
`{'csv': <class '__main__.Csv'>, 'json': <class '__main__.Json'>}` with no decorator or metaclass. Call
`super().__init_subclass__(**kw)` so it stays cooperative.

**Q: What's the difference between `__getattr__` and `__getattribute__`?**
`__getattribute__` runs on **every** attribute access; `__getattr__` runs only when normal lookup fails. A class
defining `__getattr__` returned its real attribute `1` for `l.real` and `computed missing` for `l.missing`.
Override `__getattr__` for fallbacks and proxies; overriding `__getattribute__` is easy to get wrong, because any
`self.x` inside it recurses.

**Q: Is a dataclass `Point(1, 2)` equal to a subclass instance `Point3(1, 2)`?**
No, it's `False`. The generated `__eq__` compares fields only when both objects have exactly the same class;
otherwise it returns `NotImplemented` (`Point(1, 2).__eq__(Point3(1, 2))` showed this), and Python falls back to
identity. This avoids the asymmetric-equality bugs of `isinstance` checks.

**Q: Why write an alternative constructor as a `classmethod` rather than a `staticmethod`?**
A `classmethod` receives the class it was called on, so `cls(...)` builds the right type:
`Fee.from_rupees(2.5)` returned a `Fee`. The `staticmethod` version hard-codes `Money(...)` and returned a `Money`,
even when called on `Fee`.

**Q: Why is `s.f is s.f` false?**
Each access to a method on an instance creates a new **bound method** object, which pairs the function with `s`
(`s.f.__self__ is s`). They compare equal (`s.f == s.f` is `True`), but they aren't the same object, while the
plain function `S.f` is. It matters when you register a bound method as a callback and later try to remove it by
identity. A bound method added to a `WeakSet` vanished at once (`len` was `0`), because nothing else held it; use
`weakref.WeakMethod` for weak callbacks.

## Practise it

**Practice:** Write a `Money` frozen dataclass with `amount` (a `Decimal`) and `currency`, an `__add__` that
returns `NotImplemented` for non-`Money` operands and raises `ValueError` for mixed currencies, and a
`from_string("12.50 EUR")` classmethod. Explain why `Decimal` and not `float`, and why frozen.

## References
- [Data model: special method names](https://docs.python.org/3.15/reference/datamodel.html#special-method-names)
- [`dataclasses`](https://docs.python.org/3.15/library/dataclasses.html)
- [The Python 2.3 method resolution order (C3)](https://docs.python.org/3.15/howto/mro.html)
- [PEP 544: protocols and structural subtyping](https://peps.python.org/pep-0544/)
