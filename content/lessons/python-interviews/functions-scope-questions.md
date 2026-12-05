**Baseline:** Python 3.15 (CPython 3.15.2). **Prerequisites:** defining and calling functions.

Functions are objects in Python: you can pass them, return them and attach attributes to them. Interviewers use
that to ask about scope, closures and decorators, which are where most "it worked in the REPL" bugs hide.

## LEGB: how a name is found

When Python reads a name, it searches four scopes in order:

1. **Local:** names assigned in the current function.
2. **Enclosing:** locals of any outer functions, from the innermost outwards.
3. **Global:** names at the top level of the module.
4. **Built-in:** `len`, `print`, `ValueError` and the rest of `builtins`.

The compiler decides a name's scope **when it compiles the function**. If a function assigns to a name anywhere in
its body, that name is local for the **whole** body. So `count += 1` inside a function, with `count` defined at
module level, raises `UnboundLocalError`: the read happens before the local has a value.

- `global count` makes assignments go to the module-level name.
- `nonlocal total` makes assignments go to the nearest enclosing function's name.
- Reading an outer name needs neither. Only rebinding does. Mutating (`items.append(x)`) is not rebinding.

**Trap:** shadowing a built-in. `list = [1, 2]` at module level makes every later `list(...)` call in that module
fail.

## Closures

A **closure** is an inner function that remembers variables from the enclosing scope after the outer function has
returned. Python stores those variables in **cells**, visible as `func.__closure__`. A counter factory, a
configured validator, or a decorator's wrapper are all closures.

### Late binding

A closure captures the **variable**, not its value at the time. The classic question:

```python
handlers = [lambda: i for i in range(3)]
print([h() for h in handlers])   # [2, 2, 2]
```

Every lambda reads `i` when it is **called**, and by then the loop has finished with `i == 2`. Fix it by binding
the current value as a default argument (`lambda i=i: i`), which is evaluated once per lambda, or with
`functools.partial`. The same bug appears with callbacks created in a loop.

## Parameters: `*args`, `**kwargs`, `/` and `*`

```python
def f(a, b, /, c, d=4, *args, e, g=6, **kwargs): ...
```

- Parameters before `/` are **positional-only** (3.8+). Callers can't pass them by name, so you can rename them
  later without breaking anyone.
- Parameters after `*` or `*args` are **keyword-only**. Use them for flags, so a call reads
  `connect(host, timeout=5)`, not `connect(host, 5)`.
- `*args` collects extra positional arguments into a **tuple**; `**kwargs` collects extra keyword arguments into
  a **dict**.
- At a call site, `*iterable` and `**mapping` unpack into arguments.

## Decorators

A decorator is a callable that takes a function and returns a replacement. `@timed` above `def greet` means
`greet = timed(greet)`, run once, when the `def` executes.

A good wrapper:
- accepts `*args, **kwargs` and passes them through, so it works for any signature;
- returns the wrapped function's result, including from a `try`/`finally`;
- uses **`@functools.wraps(func)`**. Without it, the wrapper replaces the function's `__name__`, `__doc__` and
  `__qualname__`, so logs, tracebacks and help show `wrapper`. `wraps` also sets `__wrapped__`, which
  `inspect.signature` follows to report the original signature.

A decorator **with arguments**, such as `@retry(times=3)`, is a function that returns a decorator: three levels
of nesting, or a class with `__call__`.

**Follow-ups to expect:**
- **Order:** stacked decorators apply bottom-up. `@a` over `@b` over `def f` means `f = a(b(f))`.
- **Standard decorators:** `functools.cache` and `lru_cache` (memoisation, arguments must be hashable),
  `functools.singledispatch`, `staticmethod`, `classmethod`, `property`, `contextlib.contextmanager`.
- **Caching methods:** `lru_cache` on a method caches `self` too, which keeps every instance alive as long as the
  cache holds it.

## Worked example

Save as `functions_demo.py`.

```python
import functools
import time

count = 0


def broken_increment():
    try:
        count += 1                  # assignment makes count local to this function
    except UnboundLocalError as e:
        print("UnboundLocalError:", e)


def make_counter():
    total = 0

    def increment():
        nonlocal total              # rebind the enclosing variable, not a new local
        total += 1
        return total

    return increment


def timed(func):
    @functools.wraps(func)          # copy __name__, __doc__ and set __wrapped__
    def wrapper(*args, **kwargs):
        start = time.perf_counter()
        try:
            return func(*args, **kwargs)
        finally:
            wrapper.calls += 1
            wrapper.last_seconds = time.perf_counter() - start

    wrapper.calls = 0
    return wrapper


@timed
def greet(name, /, greeting="Hello", *, punctuation="!"):
    """Return a greeting."""
    return f"{greeting}, {name}{punctuation}"


def show(*args, **kwargs):
    print(args, kwargs)


broken_increment()

counter = make_counter()
counter()
print(counter(), counter.__closure__[0].cell_contents)

late = [lambda: i for i in range(3)]
bound = [lambda i=i: i for i in range(3)]
print([f() for f in late], [f() for f in bound])

print(greet("Asha"), greet("Ben", "Hi", punctuation="."))
print(greet.__name__, greet.__doc__, greet.calls, greet.__wrapped__("Cy"))
try:
    greet(name="Dev")
except TypeError as e:
    print("TypeError:", e)

show(1, *[2, 3], key="v", **{"other": 4})
```

Run `python functions_demo.py`. Expected output:

```text
UnboundLocalError: cannot access local variable 'count' where it is not associated with a value
2 2
[2, 2, 2] [0, 1, 2]
Hello, Asha! Hi, Ben.
greet Return a greeting. 2 Hello, Cy!
TypeError: greet() got some positional-only arguments passed as keyword arguments: 'name'
(1, 2, 3) {'key': 'v', 'other': 4}
```

- **Second line:** the closure's cell holds `total`, which two calls raised to 2.
- **Fifth line:** `wraps` kept the name and docstring. `__wrapped__` calls the original function directly, so
  that call didn't go through the wrapper and isn't counted.
- **Sixth line:** `name` is positional-only, so passing it by keyword fails.

## Interview questions

These answers were run on CPython 3.15.2.

**Q: Why does `doubled = [rate * n for n in range(3)]` fail inside a class body that defines `rate`?**
It raises `NameError: name 'rate' is not defined`. Names defined in a class block aren't visible in nested scopes,
and the language reference says this includes comprehensions and generator expressions. Plain class-body statements
(`first = rate * 10`) see it, and so does the comprehension's outermost iterable, which is evaluated in the class
scope: `[n for n in range(rate)]` works. Move the logic into a function or a classmethod.

**Q: Which loop variables are still defined after the loop?**
A `for` loop's variable survives: after `for i in range(3)`, `i` is `2`. A comprehension's variable doesn't leak:
after `[j * j for j in range(3)]`, using `j` raises `NameError`. Leaking a loop variable into later code is a
common source of stale-value bugs.

**Q: After `except ZeroDivisionError as err:`, can you use `err` below the block?**
No: `NameError: name 'err' is not defined`. Python deletes the name at the end of the `except` block, because the
exception's traceback references the frame, and keeping it would create a reference cycle. Assign it to another
name inside the block if you need it later.

**Q: What does `functools.lru_cache` need from its arguments?**
They must be hashable, because they form the cache key: calling with a tuple worked and the second call was a hit
(`CacheInfo(hits=1, misses=1, ...)`), but a list raised `TypeError: unhashable type: 'list'`. Convert to a tuple at
the call site. The cache also keeps its arguments alive: `@lru_cache` holds the 128 most recent by default
(`maxsize=128`), while `functools.cache` and `maxsize=None` keep every distinct argument until `cache_clear()`.

**Q: How does `functools.cached_property` differ from `property`?**
It runs once and stores the result in the instance's `__dict__` under the same name; later reads don't call the
method at all. So it goes stale: after appending to `rows`, `size` still returned `2`, until `del r.size` reset it
and the next read computed `3`. It needs a `__dict__`: on a class with `__slots__` it raised
`TypeError: No '__dict__' attribute on 'Report' instance to cache 'size' property.`

**Q: `def connect(host, **options)` is called as `connect("db", **{"host": "other"})`. What happens?**
`TypeError: connect() got multiple values for argument 'host'`: the unpacked dict also supplies `host`, which a
positional argument already filled. Making `host` positional-only (`def connect(host, /, **options)`) lets an
`options["host"]` key coexist with it.

## Practise it

**Practice:** Write a `retry(times, exceptions)` decorator factory that retries a function when it raises one of
the given exceptions, re-raises the last error when it runs out, and keeps the function's name with
`functools.wraps`. Then explain why a `retry` with a mutable default such as `exceptions=[]` would be a bug.

## References
- [Execution model: naming and binding](https://docs.python.org/3.15/reference/executionmodel.html#naming-and-binding)
- [Programming FAQ: why do lambdas defined in a loop all return the same result?](https://docs.python.org/3.15/faq/programming.html#why-do-lambdas-defined-in-a-loop-with-different-values-all-return-the-same-result)
- [`functools.wraps`](https://docs.python.org/3.15/library/functools.html#functools.wraps)
- [PEP 570: positional-only parameters](https://peps.python.org/pep-0570/)
