**Baseline:** Python 3.15 (CPython 3.15.2), pytest 9.2. **Prerequisites:** the earlier steps in this track.

Senior Python interviews ask how you work in a real codebase: how you test, how you use type hints, and how a
project is packaged. This lesson covers those questions, then gives you a 45-minute mock interview, a way to score
it, and a two-week plan.

## Testing questions

**pytest or `unittest`?** `unittest` is in the standard library and uses test classes with `self.assertEqual`.
pytest runs those tests too, and adds plain `assert` statements with detailed failure output, **fixtures** and
**parametrisation**. Most teams use pytest.

- **Fixtures** provide what a test needs. A fixture that `yield`s runs its teardown after the test, even if the
  test fails. `scope="session"` shares an expensive one, such as a database container, across tests. Shared
  fixtures live in `conftest.py`.
- **Built-in fixtures:** `tmp_path` (a fresh directory), `monkeypatch` (set attributes and environment variables,
  undone afterwards), `capsys` (captured output).
- **`@pytest.mark.parametrize`** runs one test body over a table of inputs, each reported as its own test.

**Mocking.** `unittest.mock.patch("module.name")` replaces a name **where it is looked up**, not where it is
defined. If `prices.py` does `from rates import fetch_rate`, patch `prices.fetch_rate`, because `prices` holds
its own reference. Use `autospec=True` (or `create_autospec`) so a mock rejects calls that don't match the real
signature. Mock at the boundary (network, clock, randomness), not your own logic, or the tests pass while the code
is broken.

```python
# prices.py
def fetch_rate(currency: str) -> float:
    raise RuntimeError("calls a real API")


def convert(amount: float, currency: str) -> float:
    return round(amount * fetch_rate(currency), 2)
```

```python
# test_prices.py
from unittest import mock

import pytest

import prices


@pytest.fixture
def fixed_rate():
    with mock.patch("prices.fetch_rate", return_value=0.5) as fake:  # patch where it is looked up
        yield fake                                                   # teardown runs after the test


@pytest.mark.parametrize("amount, expected", [(10, 5.0), (0, 0.0), (3, 1.5)])
def test_convert(fixed_rate, amount, expected):
    assert prices.convert(amount, "EUR") == expected
    fixed_rate.assert_called_once_with("EUR")


def test_reads_config(tmp_path, monkeypatch):
    monkeypatch.setenv("APP_ENV", "test")
    config = tmp_path / "app.toml"
    config.write_text('env = "test"\n')
    assert config.read_text().startswith("env")
```

With pytest installed, `python -m pytest -q` in that folder reports `4 passed`: three parametrised cases and one
plain test.

## Typing questions

- Type hints are **not enforced at run time**. A function annotated `x: int` accepts a string. A type checker
  such as mypy or pyright finds the mismatch before the code runs, which is the point.
- Modern syntax: `list[int]` (3.9), `int | None` (3.10), `def first[T](items: list[T]) -> T` and
  `type Pair = tuple[int, int]` (3.12).
- `Protocol` for structural types (step 6), `TypedDict` for dict-shaped JSON, `Self` for methods returning their
  own class, `Literal["r", "w"]` for fixed values.
- Since 3.14, annotations are **evaluated lazily** (PEP 649 and PEP 749). A hint can name a class defined later
  in the module without quotes, and annotations aren't evaluated at import time, only when something reads them.

## Packaging questions

- **Virtual environments:** `python -m venv .venv` gives each project its own interpreter and packages, so
  projects don't fight over versions. Never `pip install` into the system Python.
- **`pyproject.toml`** is the standard project file. Its `[project]` table (PEP 621) holds the name, version,
  dependencies and Python requirement, and `[build-system]` names the build backend (PEP 517 and PEP 518).
  `setup.py` is legacy for most projects.
- **Ranges and locks:** a library declares compatible ranges (`requests>=2.31`). An application also pins exact
  versions in a lock file, so every install is identical. PEP 751 standardised a lock-file format,
  `pylock.toml`; tools such as uv, Poetry and pip-tools also have their own.
- **Wheels and sdists:** a wheel is a built, ready-to-install archive. An sdist is source that must be built,
  which may need a compiler.
- **Start-up time:** 3.15 adds explicit lazy imports (PEP 810): `lazy import json` binds the name but loads the
  module on first use.

## Checked follow-up questions

These answers were run on CPython 3.15.2 with `unittest.mock` and `typing`.

**Q: A test calls `fake.assert_called_once_wiht("EUR")` (a typo). Does it pass silently?**
No. A `Mock` creates any attribute you ask for, so this used to be a silent no-op. Now names that start with
`assert`, or with the misspellings `assret`, `asert`, `aseert` and `assrt`, raise `AttributeError`:
`'assert_called_once_wiht' is not a valid assertion. Use a spec for the mock if 'assert_called_once_wiht' is meant
to be an attribute`.

**Q: Why use `create_autospec` (or `autospec=True`) instead of a plain `Mock`?**
A plain `Mock` accepts any call: `plain("EUR", "extra", 1, 2)` succeeded. An autospecced mock checks the real
signature, so calling a one-argument function's mock with two arguments raised `TypeError: too many positional
arguments`. Tests then break when the real API changes, instead of passing against a call it would reject.

**Q: Why does `mock.patch("datetime.datetime.now")` fail?**
`TypeError: cannot set 'now' attribute of immutable type 'datetime.datetime'`: built-in types implemented in C can't
have attributes replaced. Patch the name your module uses (`mymodule.datetime`), or better, pass a clock function
into the code so tests can supply a fixed one.

**Q: Does a `TypedDict` check its values at run time?**
No. `m: Movie = {"title": "x", "year": "not an int"}` is a plain `dict`, and `isinstance(m, Movie)` raises
`TypeError: TypedDict does not support instance and class checks`. Only a type checker catches the wrong `year`.
Validate untrusted JSON with a library such as pydantic, or by hand.

**Q: A function's annotations name a class that doesn't exist. When do you find out?**
On 3.14 and later, not at definition time: `def load(path: NotDefinedYet) -> Config` defined and ran normally.
Annotations are evaluated lazily, so the `NameError` appears only when something reads `load.__annotations__`.
`annotationlib.get_annotations(load, format=Format.STRING)` returns them as strings without evaluating them:
`{'path': 'NotDefinedYet', 'return': 'Config'}`.

**Q: When do you need `MagicMock` rather than `Mock`?**
When the code under test uses special methods. `len(Mock())` raises `TypeError: object of type 'Mock' has no len()`.
A `MagicMock` preconfigures them: `len` is `0`, iteration gives `[]`, it's truthy, and `mm["k"]` returns a mock. Set
one explicitly, for example `mm.__len__.return_value = 3`, when the value matters. `mock.patch` creates a
`MagicMock` by default.

## How to run the mock

- Set a timer and answer **aloud**. If you can, record yourself, or ask a friend to read the questions and use
  the notes to probe.
- Don't look anything up. When you're unsure, reason aloud and say how you'd check. That's part of the test.
- Score each answer straight away, using the rubric below.

## Part 1: the data model and functions (10 minutes)

| Question | A strong answer mentions |
|---|---|
| What's the difference between `is` and `==`? | Identity vs `__eq__`; `is` only for `None` and sentinels; the small-int cache is a CPython detail that changed in 3.15 |
| Why is `def f(items=[])` a bug? | Defaults evaluated once at `def` time; shared object; `None` sentinel fix |
| What's a closure? Why do lambdas in a loop return the same value? | Cells; captures the variable, not the value; `i=i` default or `partial` |
| What should a decorator do with `functools.wraps`? | Keeps `__name__`, `__doc__`; sets `__wrapped__`; signature for `inspect` |

## Part 2: collections, generators and classes (10 minutes)

| Question | A strong answer mentions |
|---|---|
| Why is `in` faster on a set than a list? | Hash table vs scan; O(1) average vs O(n); hashable members; collisions |
| When would you use a generator? | Laziness, memory, early stop; single pass; no `len`; pipelines |
| What does `super()` call with multiple inheritance? | The next class in the instance's MRO; C3; cooperative `super()` in every class |
| ABC or Protocol? | Nominal vs structural; shared code vs describing needs; `runtime_checkable` checks names only |

## Part 3: errors and concurrency (15 minutes)

| Question | A strong answer mentions |
|---|---|
| What's wrong with a bare `except:`? | Catches `KeyboardInterrupt` and `SystemExit`; hides bugs; catch narrow types; re-raise |
| When do you use `raise ... from e`? | Translating to a domain error; `__cause__` vs `__context__`; `from None` |
| Explain the GIL. | One thread runs bytecode at a time; released on I/O; not thread safety; free-threaded build supported but optional since 3.14 |
| Threads, processes or `asyncio` for 10,000 HTTP calls? A CPU-heavy job? | `asyncio` or threads for I/O with a semaphore; processes for CPU; pickling cost; blocking calls freeze the loop |

## Part 4: practice and engineering (10 minutes)

| Question | A strong answer mentions |
|---|---|
| Where do you patch when mocking? | Where the name is looked up; `autospec`; mock boundaries only |
| Are type hints checked at run time? | No; checkers like mypy; gradual typing; lazy annotations since 3.14 |
| How do you make installs reproducible? | `venv`, `pyproject.toml`, ranges for libraries, a lock file for applications |

## Score each answer

| Score | Meaning |
|---|---|
| 0 | Wrong, or no answer |
| 1 | A correct definition, but no example and no trade-off |
| 2 | Correct, with an example or the mechanism behind it |
| 3 | Correct, with the mechanism, a trade-off or trap, and when you'd use it |

Fifteen questions give a maximum of 45. The pattern matters more than the total: a run of 1s in one part tells you
what to study next. Your self-score isn't an interview result. It's a way to choose what to practise.

## A two-week plan

Each day takes about an hour: read one lesson, run its worked example, and answer its practice question aloud.

| Day | Study | Practise |
|---|---|---|
| 1 | How Python interviews work (step 1) | Record three answers using the four moves |
| 2 | The data model (step 2) | Practice exercise: the shared default argument |
| 3 | Functions, scope and decorators (step 3) | Practice exercise: a `retry` decorator |
| 4 | Collections and complexity (step 4) | Build the `OrderedDict` LRU cache |
| 5 | Iterators and generators (step 5) | Practice exercise: a streaming log pipeline |
| 6 | Classes and the data model (step 6) | The `Money` dataclass |
| 7 | Rest, or redo the weakest day so far | Mock interview Parts 1 and 2 |
| 8 | Exceptions and context managers (step 7) | The `temporary_env` context manager |
| 9 | Concurrency (step 8) | Practice exercise: bounded concurrent downloads |
| 10 | Coding rounds (step 9) | Two Coding Interviews exercises, solved in Python |
| 11 | Coding rounds again | Practice exercise: merge sorted log files with a heap |
| 12 | Testing, typing and packaging (this lesson) | Write pytest tests with a fixture and a patch for one earlier exercise |
| 13 | Your weakest part from day 7 | Re-answer its four questions, recorded |
| 14 | The full mock interview | Compare your scores with day 7, and choose next week's focus |

## Practise it

**Practice:** Run the full mock interview now, before you study, and keep your scores. Run it again on day 14.
Pick the three lowest-scoring questions and write one improved answer for each.

## References
- [pytest: how to use fixtures](https://docs.pytest.org/en/stable/how-to/fixtures.html)
- [`unittest.mock`: where to patch](https://docs.python.org/3.15/library/unittest.mock.html#where-to-patch)
- [`typing`: support for type hints](https://docs.python.org/3.15/library/typing.html)
- [Writing your `pyproject.toml` (Python Packaging User Guide)](https://packaging.python.org/en/latest/guides/writing-pyproject-toml/)
- [`venv`: creation of virtual environments](https://docs.python.org/3.15/library/venv.html)
