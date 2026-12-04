**Baseline:** Python 3.15 (CPython 3.15.2), the default build with the GIL, unless a line says otherwise.
**Prerequisites:** functions, exceptions, and a rough idea of threads and processes.

"Explain the GIL" is the most predictable Python interview question, and most answers stop too early. A strong
answer says what the GIL protects, what it doesn't, which tool to use for which workload, and where the
free-threaded build stands today.

## The GIL

The **global interpreter lock** is a lock in the default CPython build that lets only **one thread at a time run
Python bytecode** in a process. It keeps the interpreter's internals, such as reference counts, consistent
without a lock on every object.

- **I/O-bound work:** a thread releases the GIL while it waits on a socket, a file or `time.sleep`, so other
  threads run. Threads help.
- **CPU-bound pure Python:** only one thread computes at a time, so threads give no speed-up, and switching adds a
  little overhead. Use processes, or move the hot loop into native code.
- **C extensions** can release the GIL while they work. NumPy, `hashlib` on large inputs and `zlib` do, so
  threads can speed those up.

**Trap:** "the GIL makes my code thread-safe". It doesn't. `counter += 1` is a read, an add and a write, and a
thread can be switched out between them. Use `threading.Lock` around read-modify-write sequences, or hand work
over a `queue.Queue`.

## The free-threaded build

- **3.13:** an **experimental** build with the GIL disabled (PEP 703), installed as a separate interpreter,
  usually called `python3.13t`.
- **3.14:** the free-threaded build became **officially supported but still optional** (PEP 779). The default
  build still has the GIL, and whether free-threading ever becomes the default is undecided.
- **3.15:** still optional. On Windows, install it with the Python install manager (`py install 3.15t`) or the
  `python-freethreaded` NuGet package; it runs as `python3.15t`. The official 3.15 macOS binaries install
  free-threading support by default.

How to tell: `python -VV` says "free-threading build", `sysconfig.get_config_var("Py_GIL_DISABLED")` is `1`, and
`sys._is_gil_enabled()` reports whether the GIL is actually off right now. It can be switched back on at start-up
with `PYTHON_GIL=1` or `-X gil=1`, and is switched on automatically, with a warning, when you import a C extension
that hasn't declared free-threading support. Pure Python code also runs somewhat slower on one thread in this
build. A good answer ends: "so I'd measure my workload and check my dependencies before switching".

## Threads, processes or `asyncio`?

| Workload | Use | Why |
|---|---|---|
| Many blocking I/O calls with ordinary libraries | `ThreadPoolExecutor` | The GIL is released while waiting; simple code |
| Very many concurrent network connections | `asyncio` | One thread, thousands of tasks, cheap waits |
| CPU-bound pure Python | `ProcessPoolExecutor` | Separate processes, so separate GILs, on separate cores |
| CPU-bound, data already in NumPy or similar | Threads, or the library's own parallelism | The native code releases the GIL |

- **Processes** cost start-up time and memory, and every argument and result is **pickled** to cross the process
  boundary. Send big chunks of work, not millions of tiny calls. On Windows and macOS, child processes start with
  `spawn` and re-import your main module, so the entry point must sit under `if __name__ == "__main__":`. Since
  3.14, Linux defaults to `forkserver` instead of `fork`.
- **`asyncio`** is cooperative: a task runs until it reaches `await`. One blocking call (`time.sleep`,
  `requests.get`, a slow CPU loop) freezes **every** task on the loop. Move blocking calls off the loop with
  `await asyncio.to_thread(func)`.
- **Subinterpreters:** 3.14 added `concurrent.interpreters` and `InterpreterPoolExecutor` (PEP 734): isolated
  interpreters in one process, each with its own GIL. It's new, so mention it as an option to evaluate, not a
  default.

## `asyncio` questions

- Calling a coroutine function only creates a coroutine object. Nothing runs until it is awaited or wrapped in a
  task. Forgetting `await` produces a "coroutine ... was never awaited" `RuntimeWarning`.
- `asyncio.gather` runs awaitables concurrently and returns results in argument order.
- `asyncio.TaskGroup` (3.11) is the structured alternative: if a task fails, it cancels the others and raises an
  `ExceptionGroup`.
- `async with asyncio.timeout(seconds)` (3.11) cancels the block when time runs out and raises `TimeoutError`.
- Limit concurrency with an `asyncio.Semaphore`, so 10,000 tasks don't open 10,000 connections at once.

## Worked example

Save as `concurrency_demo.py`.

```python
import asyncio
import sys
import sysconfig
import threading
import time
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor


def fetch(url):
    time.sleep(0.2)                  # blocking I/O: the GIL is released while waiting
    return f"{url}: 200"


def count_primes(limit):
    """CPU-bound pure Python: holds the GIL in a default build."""
    return sum(all(n % d for d in range(2, int(n ** 0.5) + 1)) for n in range(2, limit))


async def fetch_async(url):
    await asyncio.sleep(0.2)         # yields to the event loop; never call time.sleep here
    return f"{url}: 200"


async def main_async(urls):
    async with asyncio.timeout(1):
        return await asyncio.gather(*(fetch_async(u) for u in urls))


def main():
    print("free-threaded build:", sysconfig.get_config_var("Py_GIL_DISABLED") == 1)
    print("GIL enabled now:", sys._is_gil_enabled())

    urls = ["/a", "/b", "/c", "/d"]
    start = time.perf_counter()
    with ThreadPoolExecutor(max_workers=4) as pool:
        results = list(pool.map(fetch, urls))
    print(results, "threads overlapped:", time.perf_counter() - start < 0.6)

    start = time.perf_counter()
    results = asyncio.run(main_async(urls))
    print(results, "tasks overlapped:", time.perf_counter() - start < 0.6)

    with ProcessPoolExecutor(max_workers=2) as pool:
        print("primes:", list(pool.map(count_primes, [10_000, 20_000])))

    lock = threading.Lock()
    total = 0

    def add(n):
        nonlocal total
        for _ in range(n):
            with lock:               # += is read, add, write: protect it
                total += 1

    threads = [threading.Thread(target=add, args=(50_000,)) for _ in range(4)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    print("locked total:", total)


if __name__ == "__main__":           # required: worker processes re-import this module
    main()
```

Run `python concurrency_demo.py`. Expected output on the default build:

```text
free-threaded build: False
GIL enabled now: True
['/a: 200', '/b: 200', '/c: 200', '/d: 200'] threads overlapped: True
['/a: 200', '/b: 200', '/c: 200', '/d: 200'] tasks overlapped: True
primes: [1229, 2262]
locked total: 200000
```

- **Lines 3 and 4:** four 0.2-second waits finished in well under 0.6 seconds, because they overlapped. Sequential
  calls would take 0.8 seconds. On a heavily loaded machine the check could print `False`.
- **Line 5:** each limit ran in its own process. `pool.map` returns results in input order.
- **Run it with `python3.15t`:** the first two lines change to `True` and `False`, and the rest stays the same.

## Interview questions

These answers were run on CPython 3.15.2 (default build) on Windows.

**Q: One of three awaitables passed to `asyncio.gather` raises. What happens to the other two?**
`gather` raises the first exception at once (`ValueError: bad item` arrived while the others had finished nothing),
but the other awaitables are **not** cancelled: after a short wait, both had run to completion. With
`return_exceptions=True` it returns everything in order instead, `[0, ValueError('bad item')]`. Use
`asyncio.TaskGroup` when one failure should cancel the rest.

**Q: Why does `asyncio.run(...)` fail inside a Jupyter cell or an `async def`?**
`RuntimeError: asyncio.run() cannot be called from a running event loop`. `asyncio.run` creates and closes its own
loop, so it can't start inside one that's already running. Inside async code, `await` the coroutine; in Jupyter,
which already runs a loop, use top-level `await`.

**Q: Two concurrent requests each set a `ContextVar`. Do they see each other's value?**
No. Each task runs in a **copy** of the context taken when it was created, so handlers that set `request_id` to
`"r1"` and `"r2"` each read back their own value, and the caller still saw `"none"`. That's why request ids and
tracing spans live in `contextvars`, not globals or thread-locals.

**Q: A function submitted to a `ThreadPoolExecutor` raises. When do you find out?**
Only when you ask: `submit` returned normally, and the `KeyError` was raised by `future.result()`. A future whose
result is never read keeps its exception quietly. Always collect results, for example with `as_completed`, or
attach a callback that logs `future.exception()`.

**Q: Why can't you submit a lambda to a `ProcessPoolExecutor`?**
Work crosses to the child process by pickling, and functions are pickled by name. A lambda has no importable name:
`PicklingError: Can't pickle <function <lambda> at 0x...>: it's not found as __main__.<lambda>`. Pass a module-level
function, or `functools.partial` of one, to bind arguments.

**Q: You call `asyncio.create_task(send_email())` and never keep the result. What can go wrong?**
The event loop keeps only a weak reference to tasks, so a task with no other reference can be garbage-collected
before it finishes. The `asyncio` docs recommend keeping a strong reference, for example in a set from which each
task removes itself with `add_done_callback(tasks.discard)`, or using a `TaskGroup`, which holds its tasks.

## Practise it

**Practice:** Write a script that downloads 50 URLs (use `asyncio.sleep` with random delays to fake the network)
with at most 5 requests in flight, using `asyncio.Semaphore`, and a 2-second timeout per request. Then explain
how you would do the same with `ThreadPoolExecutor(max_workers=5)`, and which you would choose for 50 URLs and for
50,000.

## References
- [Python support for free threading](https://docs.python.org/3.15/howto/free-threading-python.html)
- [PEP 779: criteria for supported status for free-threaded Python](https://peps.python.org/pep-0779/)
- [`concurrent.futures`](https://docs.python.org/3.15/library/concurrent.futures.html)
- [`asyncio` task groups and timeouts](https://docs.python.org/3.15/library/asyncio-task.html)
- [Glossary: global interpreter lock](https://docs.python.org/3.15/glossary.html#term-global-interpreter-lock)
