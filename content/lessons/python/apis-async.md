**Baseline:** Python 3.12 or later (tested with CPython 3.15), FastAPI 0.165, uvicorn 0.55. **Prerequisites:** "Type hints, dataclasses and pytest". In an active environment, run `pip install fastapi uvicorn`.

## What you will learn
You will learn what `async` and `await` do, then build a small FastAPI service that returns JSON and runs several waits at once.

## async and await
Calling an `async def` function does not run its body; it returns a coroutine that an event loop runs. Inside it, `await` pauses the coroutine until the awaited operation finishes, and the loop runs other coroutines meanwhile. So one thread can keep many network calls in flight, which suits I/O-bound work. `asyncio.gather` runs several awaitables concurrently and returns their results in order.

A blocking call such as `time.sleep` inside `async def` stalls the whole event loop, and every other request waits. Use async libraries in async code. If a FastAPI handler must call blocking code, declare it with plain `def`; FastAPI then runs it in a thread pool.

## How FastAPI turns functions into endpoints
FastAPI turns a decorated async function into an endpoint. `@app.get("/health")` registers the function for GET requests to `/health`. When it returns a dict, FastAPI sends it as JSON, so GET `/health` below returns `{"status": "UP"}`. Path parameters such as `{name}` and typed arguments become validated inputs: if `repeat: int` receives `abc`, FastAPI answers 422 and never calls your function. It also builds interactive docs at `/docs`.

uvicorn is the server that runs the app. `uvicorn main:app --reload` imports the module `main` (the file `main.py`), serves its object `app`, and restarts when code changes. Use `--reload` only in development.

## Worked example
Save as `main.py`:

```python
import asyncio

from fastapi import FastAPI

app = FastAPI()


@app.get("/health")
async def health():
    return {"status": "UP"}


async def fetch_score(name: str) -> int:
    await asyncio.sleep(0.5)  # stands in for a database or HTTP call
    return len(name)


@app.get("/scores/{name}")
async def scores(name: str, repeat: int = 3):
    results = await asyncio.gather(*(fetch_score(name) for _ in range(repeat)))
    return {"name": name, "scores": results}
```

Start the server with `uvicorn main:app --reload`. In a second terminal:

```bash
curl -w '\n' http://127.0.0.1:8000/health
curl -w '\n' "http://127.0.0.1:8000/scores/ada?repeat=3"
```

Expected output:

```text
{"status":"UP"}
{"name":"ada","scores":[3,3,3]}
```

The second request awaits three half-second calls but returns in about half a second, because `gather` runs them concurrently.

## Practice and self-review
- Make `fetch_score` call `time.sleep(0.5)` instead. Time the request with `curl -w "%{time_total}\n"` and explain the result.
- Request `/scores/ada?repeat=abc`. Which line decided the 422?
- Find the `repeat` parameter at `http://127.0.0.1:8000/docs`.
- Test `/health` with `fastapi.testclient.TestClient` (it needs `httpx`).

## References
- [asyncio](https://docs.python.org/3/library/asyncio.html)
- [FastAPI](https://fastapi.tiangolo.com/)
