**Baseline:** Node.js 24. **Prerequisites:** JavaScript functions, and the previous lesson, *The event loop*.

## What you will learn
How promises represent work that finishes later, and how to use `async`/`await` to run work in sequence or in parallel without losing errors.

## Promises and await
A promise is a result that is not ready yet. It starts **pending** and settles once: **fulfilled** with a value or **rejected** with an error. An `async` function always returns a promise. Inside it, `await` pauses that function until the promise settles, then returns the value or throws the error. It does not block the thread: while one function waits, the event loop serves other work.

## Sequential or parallel
Each `await` waits for the one before it. That is right when step two needs step one's result. For independent calls, start them together and wait once. The total time is then the slowest call, not the sum.

- `Promise.all` rejects as soon as one promise rejects. Use it when you need every result.
- `Promise.allSettled` waits for all and reports each outcome. Use it when partial success is fine.

For long lists, work in batches so you do not overload a database or an API.

## Handle every rejection
Use `try`/`catch` where you can respond usefully. A rejection nobody handles is an **unhandled rejection**, and current Node versions exit with a non-zero code when one happens. Common causes are a missing `await` and no `.catch` on the top-level call.

## Worked example
Save as `async-demo.mjs` and run `node async-demo.mjs`. `sleep` stands in for a database call.

```javascript
import { setTimeout as sleep } from 'node:timers/promises';

async function fetchUser(id) {
  await sleep(100); // stands in for a database or HTTP call
  if (id < 0) throw new Error(`bad id ${id}`);
  return { id, name: `user-${id}` };
}

const elapsed = (start) => `${Math.round((Date.now() - start) / 100) * 100}ms`;

async function main() {
  let start = Date.now();
  const a = await fetchUser(1);
  const b = await fetchUser(2);
  console.log('sequential', a.name, b.name, elapsed(start));

  start = Date.now();
  const [c, d] = await Promise.all([fetchUser(3), fetchUser(4)]);
  console.log('parallel', c.name, d.name, elapsed(start));

  try {
    await fetchUser(-1);
  } catch (err) {
    console.log('caught', err.message);
  }

  const results = await Promise.allSettled([fetchUser(5), fetchUser(-2)]);
  console.log('settled', results.map((r) => r.status).join(','));
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
```

Expected output:

```text
sequential user-1 user-2 200ms
parallel user-3 user-4 100ms
caught bad id -1
settled fulfilled,rejected
```

The second sequential call starts only after the first finishes, so that pair takes twice as long.

## Practice and self-review
1. Remove the `try`/`catch` around `fetchUser(-1)`. What is printed, and what is the exit code?
2. Change `Promise.allSettled` to `Promise.all`. What happens, and why?
3. Write `fetchMany(ids, batchSize)` that fetches in batches with `Promise.all`.

## References
- [Node.js timers promises API](https://nodejs.org/docs/latest/api/timers.html)
