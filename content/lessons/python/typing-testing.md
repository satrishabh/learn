**Baseline:** Python 3.12 or later (tested with CPython 3.15), pytest 9.2, mypy 2.4, ruff 0.17. **Prerequisites:** "Virtual environments and packaging". In an active environment, run `pip install mypy ruff pytest`.

## What you will learn
You will add type hints, model data with dataclasses, and catch mistakes with mypy for types, ruff for lint and pytest for tests.

## Type hints are checked by tools, not at runtime
A type hint says what a function expects and returns: `def next_step(lesson: Lesson) -> Lesson`. Python does not enforce hints at runtime. `Lesson("Intro", "one")` runs and stores a string where you meant an int. A static type checker reads the hints and reports the mismatch before you run anything. Check types with `mypy`. Editors use the same hints for completion.

## Dataclasses
`@dataclass` generates `__init__`, `__repr__` and `__eq__` from annotated fields, so a small record needs almost no code. `@dataclass(frozen=True)` makes instances immutable: their fields cannot be reassigned, and `lesson.step = 5` raises `FrozenInstanceError`. To change a frozen value, build a new one, as `next_step` does. Frozen instances are also hashable, so they can be set members.

## Lint and test
`ruff` lints code: it flags unused imports, undefined names and common mistakes. `pytest` finds files named `test_*.py`, runs each function whose name starts with `test`, and shows the values involved when a plain `assert` fails. A test can be as small as one assert. `pytest.raises` checks for an expected exception.

## Worked example
Save as `lessons.py`:

```python
from dataclasses import dataclass


@dataclass(frozen=True)
class Lesson:
    title: str
    step: int


def next_step(lesson: Lesson) -> Lesson:
    return Lesson(lesson.title, lesson.step + 1)
```

Save as `test_lessons.py`:

```python
import dataclasses

import pytest

from lessons import Lesson, next_step


def test_lesson():
    assert Lesson("Intro", 1).step == 1


def test_next_step_returns_a_new_lesson():
    first = Lesson("Intro", 1)
    assert next_step(first) == Lesson("Intro", 2)
    assert first.step == 1


def test_fields_cannot_be_reassigned():
    with pytest.raises(dataclasses.FrozenInstanceError):
        Lesson("Intro", 1).step = 5
```

Run `pytest -q`, then `mypy lessons.py` and `ruff check .`. Expected `pytest` output (time varies); the checkers report no issues:

```text
3 passed in 0.03s
```

Now save `bad.py` with `from lessons import Lesson` on line 1 and `broken = Lesson("Intro", "one")` on line 2, and run `mypy bad.py`:

```text
bad.py:2: error: Argument 2 to "Lesson" has incompatible type "str"; expected "int"  [arg-type]
Found 1 error in 1 file (checked 1 source file)
```

`python bad.py` runs without complaint. Only the checker sees the bug.

## Practice and self-review
- Remove `frozen=True` and run `pytest`. Which test fails, and why?
- Test that two lessons with the same fields are equal. Which generated method makes it pass?
- Add an unused `import os` and run `ruff check .`.

## References
- [dataclasses](https://docs.python.org/3/library/dataclasses.html)
- [typing](https://docs.python.org/3/library/typing.html)
- [pytest](https://docs.pytest.org/)
