## Generators and decorators

**Generators** produce values lazily:

```python
def read_chunks(path, size=1024):
    with open(path, 'rb') as f:
        while chunk := f.read(size):
            yield chunk
```

**Decorators** wrap behaviour:

```python
import functools, time

def timed(fn):
    @functools.wraps(fn)
    def wrapper(*args, **kwargs):
        start = time.perf_counter()
        try:
            return fn(*args, **kwargs)
        finally:
            print(f'{fn.__name__}: {time.perf_counter() - start:.3f}s')
    return wrapper
```

## Concurrency with asyncio

**asyncio** runs many I/O tasks concurrently:

```python
import asyncio, httpx

async def main(urls):
    async with httpx.AsyncClient() as client:
        return await asyncio.gather(*(client.get(u) for u in urls))
```

The GIL limits CPU-bound threads; use `multiprocessing` or `concurrent.futures.ProcessPoolExecutor` for CPU work.