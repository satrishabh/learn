**Baseline:** Python 3.12 or later, standard library only (tested with CPython 3.15). **Prerequisites:** "APIs
with FastAPI and asyncio": `async def`, `await` and `asyncio.gather`.

## What you will learn
You will write decorators that keep the wrapped function's identity, build lazy generator pipelines, and run
async work with structure: a `TaskGroup`, a concurrency limit and a timeout. You will also learn when threads,
processes or async are the right tool.

## Decorators
A decorator is a function that takes a function and returns a replacement. `@timed` above `def load()` means
`load = timed(load)`, run once when the module loads. The replacement, usually called `wrapper`, accepts
`*args, **kwargs` and calls the original.

- Always decorate the wrapper with `@functools.wraps(fn)`. Without it, the wrapped function's `__name__`,
  docstring and signature become the wrapper's, which confuses logs, debuggers and frameworks such as FastAPI
  and pytest that inspect signatures.
- A decorator **with arguments**, such as `@retry(times=3)`, is a factory: `retry(3)` runs first and returns the
  real decorator. That gives three nested functions.
- To decorate an `async def`, the wrapper must also be `async def` and must `await` the original. A plain
  wrapper would return the coroutine without running it.
- Retry only failures that are safe to repeat, such as a reset connection on an idempotent request. Never retry
  a validation error.

## Generators: lazy pipelines
A function containing `yield` returns a **generator**. Its body runs only as values are requested, one at a time,
and pauses at each `yield`. So you can chain stages, such as parse, then filter, then batch, and memory stays flat
whatever the input size. Each stage pulls one item from the stage before it. `itertools` adds ready-made stages,
such as `islice` and `batched` (Python 3.12).

Traps:
- A generator is **single-use**. After one full pass it is exhausted, and a second loop sees nothing, without
  any error. Call the generator function again for a fresh pass.
- Nothing runs until something consumes the generator, so errors and side effects happen later than you might
  expect.
- `yield from inner()` delegates to another generator.

## Structured async: TaskGroup, limits and timeouts
`asyncio.gather` from the previous lesson starts work and collects results. `asyncio.TaskGroup` (Python 3.11)
adds **structure**: the `async with` block doesn't exit until every task has finished. If one task fails, the
group cancels the others and raises an `ExceptionGroup`, which you handle with `except*`. No task is left running
in the background.

- `asyncio.Semaphore(n)` caps how many tasks do something at once, so 10,000 tasks don't open 10,000 connections.
- `asyncio.timeout(seconds)` cancels the work inside it when time runs out and raises `TimeoutError`.
- A blocking call, such as `time.sleep` or a synchronous database driver, freezes the whole event loop. Move it to
  a thread with `await asyncio.to_thread(fn, ...)`.

## Threads, processes or async?
| Work | Tool |
|---|---|
| Many network waits, with async libraries | `asyncio` |
| Network waits with blocking libraries | `ThreadPoolExecutor` or `asyncio.to_thread` |
| CPU-heavy Python code | `ProcessPoolExecutor` |

In the standard CPython build, the **GIL** lets only one thread run Python bytecode at a time. So threads speed up
waiting, but not pure-Python computation. CPython 3.13 added an optional free-threaded build without the GIL as an
experiment (PEP 703), and 3.14 made it officially supported (PEP 779). Check that your libraries support it before
you rely on it.

## Worked example
This script parses learning events lazily, batches them, and sends the batches to a stand-in for
progress-service. One send fails once and is retried. Save as `sync_progress.py` and run
`python sync_progress.py`.

```python
import asyncio
import functools
import itertools
from collections import Counter

LINES = [
    "asha,java,lesson_complete",
    "ravi,golang,lesson_complete",
    "not a valid line",
    "meera,java,quiz_failed",
    "asha,python,lesson_complete",
    "ravi,golang,lesson_complete",
    "meera,python,lesson_complete",
]


def parse(lines):
    """Yield one event per valid line, lazily."""
    for n, line in enumerate(lines, start=1):
        parts = line.split(",")
        if len(parts) != 3:
            print(f"skip line {n}: {line!r}")
            continue
        user, topic, event = parts
        yield {"user": user, "topic": topic, "event": event}


def completions(events):
    for event in events:
        if event["event"] == "lesson_complete":
            yield event


def retry(times, exceptions=(ConnectionError,)):
    """Decorator factory: retry an async function on the given exceptions."""
    def decorate(fn):
        @functools.wraps(fn)
        async def wrapper(*args, **kwargs):
            for attempt in range(1, times + 1):
                try:
                    return await fn(*args, **kwargs)
                except exceptions as err:
                    if attempt == times:
                        raise
                    print(f"{fn.__name__} batch {args[0]}: attempt {attempt} failed ({err}), retrying")
        return wrapper
    return decorate


attempts = Counter()


@retry(times=3)
async def send(batch_no, batch):
    """Stands in for a POST to progress-service."""
    attempts[batch_no] += 1
    await asyncio.sleep(0.05)
    if batch_no == 2 and attempts[batch_no] == 1:
        raise ConnectionError("connection reset")
    return len(batch)


async def main():
    events = completions(parse(LINES))
    print("first pass:", sum(1 for _ in events), "| second pass:", sum(1 for _ in events))

    limit = asyncio.Semaphore(2)  # at most two requests in flight

    async def guarded(batch_no, batch):
        async with limit:
            return await send(batch_no, batch)

    batches = itertools.batched(completions(parse(LINES)), 2)
    async with asyncio.timeout(2):
        async with asyncio.TaskGroup() as tg:
            tasks = [tg.create_task(guarded(no, b)) for no, b in enumerate(batches, start=1)]
    print("events sent per batch:", [t.result() for t in tasks])
    print("attempts:", dict(attempts), "| wrapped name:", send.__name__)

    try:
        async with asyncio.timeout(0.1):
            await asyncio.sleep(1)  # a call that hangs
    except TimeoutError:
        print("gave up after 0.1 s")


asyncio.run(main())
```

Expected output:

```text
skip line 3: 'not a valid line'
first pass: 5 | second pass: 0
skip line 3: 'not a valid line'
send batch 2: attempt 1 failed (connection reset), retrying
events sent per batch: [2, 2, 1]
attempts: {1: 1, 2: 2, 3: 1} | wrapped name: send
gave up after 0.1 s
```

The second pass counts 0 because the generator was already exhausted. Five completions make three batches of at
most two. Thanks to `functools.wraps`, `send.__name__` is still `send` and not `wrapper`.

## Practice and self-review
- Remove `@functools.wraps(fn)`. Which printed name changes, and why does the retry message keep the old one?
- Change `times=3` to `times=1`. What does the `TaskGroup` raise, and what happens to the other batches? Catch it
  with `except* ConnectionError`.
- Replace `await asyncio.sleep(0.05)` in `send` with `time.sleep(0.05)`, and time the whole run with
  `time.perf_counter()`. The output is the same, so why is the run slower? Fix it with `asyncio.to_thread`.
- Write a generator `read_lines(path)` that yields stripped lines from a file, and feed it into `parse`.
- When would you choose `ProcessPoolExecutor` over `asyncio` for a job in progress-service?

## References
- [functools.wraps](https://docs.python.org/3/library/functools.html#functools.wraps)
- [Generators (functional programming HOWTO)](https://docs.python.org/3/howto/functional.html#generators)
- [asyncio task groups and timeouts](https://docs.python.org/3/library/asyncio-task.html)
- [itertools](https://docs.python.org/3/library/itertools.html)
