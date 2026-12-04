**Baseline:** Python 3.15 (CPython 3.15.2). **Prerequisites:** `try`/`except`, the `with` statement.

Error-handling questions show whether you write code that fails clearly. Expect "what's wrong with a bare
`except`?", "what does `raise ... from` do?" and "write a context manager".

## The exception hierarchy

```text
BaseException
├── SystemExit, KeyboardInterrupt, GeneratorExit
├── BaseExceptionGroup
└── Exception
    ├── ValueError, TypeError, KeyError, IndexError, OSError (FileNotFoundError, ...), ...
    └── ExceptionGroup
```

- Catch `Exception` (or something narrower), not `BaseException`. A bare `except:` catches **everything**,
  including `KeyboardInterrupt` and `SystemExit`, so Ctrl+C and `sys.exit()` stop working inside it.
- `asyncio.CancelledError` subclasses `BaseException` (since 3.8), so a broad `except Exception` doesn't swallow
  task cancellation.
- Catch the narrowest type you can **handle**. If you can't do anything useful, let it propagate.

## `try`, `except`, `else`, `finally`

- `else` runs only if the `try` block raised nothing. Put code there that shouldn't be covered by the `except`,
  so you don't accidentally catch its errors.
- `finally` always runs: after success, after a handled exception, and while an unhandled one propagates.
- **Trap:** `return`, `break` or `continue` inside `finally` silently discards an exception in flight. Since 3.14
  (PEP 765) the compiler emits a `SyntaxWarning` for it.

## EAFP and LBYL

Python style is usually **EAFP**, "easier to ask forgiveness than permission": try the operation and handle the
exception. **LBYL**, "look before you leap", checks first.

- `os.path.exists(p)` followed by `open(p)` is a race: the file can disappear in between (time-of-check to
  time-of-use). `try: open(p)` / `except FileNotFoundError` has no gap.
- EAFP is not a rule to wrap everything in `try`. When failure is common and the check is cheap
  (`if key in cache`), LBYL reads better and is faster, because raising and catching costs more than a check.

## Chaining: `raise ... from`

- Raising inside an `except` block sets the new exception's `__context__`. The traceback says "During handling of
  the above exception, another exception occurred", which reads like a bug in the handler.
- `raise ConfigError(...) from e` sets `__cause__`. The traceback says "The above exception was the direct cause
  of the following exception". Use it when you translate a low-level error into your own domain error.
- `raise ... from None` hides the original. Use it only when the original adds nothing.
- A bare `raise` re-raises the current exception with its traceback intact. `raise e` also works but adds the
  current line to the traceback.

Since 3.11 you can also call `e.add_note("while loading row 7")` and re-raise; the note prints under the message.

## Exception groups and `except*`

Python 3.11 added `ExceptionGroup`, which carries several unrelated exceptions at once, and `except*`, which
handles each matching type in the group. You meet them with `asyncio.TaskGroup`: when tasks fail, it cancels the rest
and raises an `ExceptionGroup` holding the errors, even if only one task failed. Each `except*` clause can run, and anything not matched is re-raised.

## Custom exceptions

Subclass `Exception`, not `BaseException`. A library should have one base class (`class PaymentError(Exception)`)
with specific subclasses, so callers can catch either level. Put useful data in attributes, and keep the
original cause with `from`.

## Context managers

`with cm as x:` calls `cm.__enter__()` (its return value becomes `x`), runs the block, then **always** calls
`cm.__exit__(exc_type, exc, tb)`. If `__exit__` returns a true value, the exception is **suppressed**. Return
`False` or `None` unless suppressing is the point.

- **`contextlib.contextmanager`**: write a generator. Code before `yield` is the setup, the yielded value is `x`,
  code after `yield` is the teardown. Wrap the `yield` in `try`/`finally` (or `except`), or the teardown is
  skipped when the block raises.
- **`contextlib.suppress(FileNotFoundError)`**: ignore one specific exception on purpose.
- **`contextlib.ExitStack`**: enter a number of context managers known only at run time, such as a list of
  files, and close them all in reverse order.
- **`async with`** uses `__aenter__` and `__aexit__`; `contextlib.asynccontextmanager` is the generator version.

Typical uses: files, locks, database transactions, temporary directories, timing blocks, patching in tests.

## Worked example

Save as `errors_demo.py`.

```python
import contextlib
import json


class ConfigError(Exception):
    """Raised when the application configuration is invalid."""


def load_port(text):
    try:
        return int(json.loads(text)["port"])
    except (json.JSONDecodeError, KeyError, ValueError) as e:
        raise ConfigError(f"bad config: {text!r}") from e


class Timer:
    def __enter__(self):
        print("  enter")
        return self

    def __exit__(self, exc_type, exc, tb):
        print("  exit, exception:", exc_type.__name__ if exc_type else None)
        return False                 # do not suppress the exception


@contextlib.contextmanager
def transaction(log):
    log.append("begin")
    try:
        yield log
    except Exception:
        log.append("rollback")
        raise
    else:
        log.append("commit")


print(load_port('{"port": "8080"}'))
try:
    load_port('{"host": "db"}')
except ConfigError as e:
    print(f"{type(e).__name__}: {e} <- caused by {type(e.__cause__).__name__}: {e.__cause__}")

try:
    with Timer():
        1 / 0
except ZeroDivisionError:
    print("handled outside the with block")

for fail in (False, True):
    log = []
    try:
        with transaction(log):
            if fail:
                raise RuntimeError("insert failed")
    except RuntimeError:
        pass
    print(log)

with contextlib.suppress(FileNotFoundError):
    open("does-not-exist.txt")
print("suppressed only FileNotFoundError")

print(issubclass(KeyboardInterrupt, Exception), issubclass(KeyboardInterrupt, BaseException))

try:
    raise ExceptionGroup("batch failed", [ValueError("row 3"), KeyError("id")])
except* ValueError as group:
    print("values:", [str(e) for e in group.exceptions])
except* KeyError as group:
    print("keys:", [repr(e) for e in group.exceptions])
```

Run `python errors_demo.py` in a folder without a `does-not-exist.txt` file. Expected output:

```text
8080
ConfigError: bad config: '{"host": "db"}' <- caused by KeyError: 'port'
  enter
  exit, exception: ZeroDivisionError
handled outside the with block
['begin', 'commit']
['begin', 'rollback']
suppressed only FileNotFoundError
False True
values: ['row 3']
keys: ["KeyError('id')"]
```

- **Second line:** the domain error keeps the low-level cause in `__cause__`, so the log shows both.
- **Lines 3 to 5:** `__exit__` ran even though the block raised, and returning `False` let the error propagate.
- **Lines 6 and 7:** the generator-based manager commits on success and rolls back, then re-raises, on failure.
- **Last two lines:** both `except*` clauses ran, one for each part of the group.

## Interview questions

These answers were run on CPython 3.15.2.

**Q: Is `except ValueError, TypeError:` valid Python?**
Since 3.14 (PEP 758), yes: it catches either type, exactly like `except (ValueError, TypeError):`. With `as`, the
brackets are still required: `except ValueError, TypeError as e:` is a `SyntaxError` ("multiple exception types must
be parenthesized when using 'as'"). In Python 2 the unbracketed form meant "catch `ValueError` as `TypeError`",
which is why older guides warn against it; on 3.13 and earlier it doesn't compile.

**Q: Why does a logged `KeyError` look like `'user_id'`, with quotes?**
`str(KeyError("user_id"))` is the `repr` of the key, `'user_id'`, unlike other exceptions. `e.args[0]` gives the
bare key. Log `repr(e)` or `type(e).__name__` alongside, or a missing key reads like an empty message.

**Q: Why shouldn't you validate input with `assert`?**
`python -O` removes `assert` statements: `assert 1 == 2, 'boom'` raised `AssertionError: boom` normally and did
nothing under `-O`. Use `assert` for internal invariants and tests, and raise `ValueError` or a domain error for
input checks.

**Q: A handler lists `except Exception:` before `except ValueError:`. What happens to a `ValueError`?**
The first matching clause wins, so `except Exception` handles it and the `ValueError` clause is never reached.
Python gives no warning. Order handlers from most specific to most general.

**Q: A deprecated function is called three times in a loop. How many warnings are printed?**
One. The default action shows a warning once per location (module and line), so the loop printed a single
`DeprecationWarning`. `DeprecationWarning` is shown by default only when the warned-about code is called from
`__main__` (PEP 565); `stacklevel=2` points it at the caller. Run tests with `-W error::DeprecationWarning` to catch
them all.

**Q: If `__enter__` raises, does `__exit__` run?**
No. The `with` statement calls `__exit__` only once `__enter__` has returned: a `__enter__` that raised
`ConnectionError` printed "enter" and went straight to the caller's handler, with no "exit ran". Clean up anything
`__enter__` acquired before the failure inside `__enter__` itself, or build the manager with `ExitStack`.

## Practise it

**Practice:** Write a `temporary_env(**values)` context manager with `contextlib.contextmanager` that sets
environment variables for the duration of a `with` block and restores the previous values, including removing
variables that didn't exist before, even if the block raises. Then explain why the `yield` must sit inside
`try`/`finally`.

## References
- [Built-in exceptions and their hierarchy](https://docs.python.org/3.15/library/exceptions.html#exception-hierarchy)
- [Errors and exceptions tutorial: chaining, groups and notes](https://docs.python.org/3.15/tutorial/errors.html)
- [`contextlib`](https://docs.python.org/3.15/library/contextlib.html)
- [PEP 765: disallow return, break and continue that exit a finally block](https://peps.python.org/pep-0765/)
