**Baseline:** Node.js 24. **Prerequisites:** the event loop (step 3).

Almost every Node.js service is a chain of asynchronous calls. Interviewers check that you can run them in the
right order, in parallel when it's safe, with errors that are never lost, and with a way to give up.

## Promises in four facts

1. A promise is **pending**, then settles once: **fulfilled** with a value or **rejected** with a reason. It never
   changes after that.
2. `.then`, `.catch` and `.finally` return a **new** promise, which is why they chain. A callback that throws
   makes the next promise reject.
3. An `async` function **always** returns a promise. `return x` fulfils it, and `throw err` rejects it.
4. `await` pauses only the current `async` function. The thread carries on with other work.

## Error handling

- Wrap `await` calls in `try`/`catch`, or attach `.catch` to the promise. Reject with `Error` objects, not
  strings, so the stack trace survives.
- **Trap:** `return promise` inside `try` does not catch that promise's rejection, because the function has
  already left the `try` block. Write `return await promise` when the `catch` or `finally` must see it.
- **Trap:** `items.forEach(async (item) => { await save(item); })` does not wait for anything, and the rejections
  are unhandled. Use `for...of` with `await` to run in sequence, or `Promise.all(items.map(...))` to run in
  parallel.
- **Unhandled rejections crash the process.** Since Node 15, the default mode is `throw`: a rejection with no
  handler is raised as an uncaught exception. A `process.on('unhandledRejection')` handler is the place to log it.
  The safe default is to log and exit, then let the process manager restart the service.

## Sequential or parallel?

`await a(); await b();` runs one after the other, so it takes the sum of both times. If the calls are
independent, start both and then wait: `const [x, y] = await Promise.all([a(), b()])`. That takes the time of
the slower one.

| Combinator | Settles when | Result |
|---|---|---|
| `Promise.all` | All fulfil, or the **first** rejects | Array of values in input order, or the first error |
| `Promise.allSettled` | All settle | Array of `{ status, value }` or `{ status, reason }`; never rejects |
| `Promise.race` | The **first** settles, either way | That value or error |
| `Promise.any` | The first **fulfils**, or all reject | That value, or an `AggregateError` holding every error |

**Trap:** when `Promise.all` rejects, the other operations keep running. Promises can't be cancelled; you have to
stop the work itself, for example with an `AbortSignal`.

**Trap:** `Promise.race` with a timer is a common way to write a timeout, but the losing operation still runs.
Pass a signal to the operation instead, so it actually stops.

## Limit concurrency

`Promise.all(ids.map(fetchUser))` with 10,000 ids starts 10,000 requests at once. That can exhaust sockets, file
handles or a database pool, and it looks like an attack to the API you call. Run at most N at a time: a small
pool of workers that take the next item from a shared index (shown below), or a library such as `p-limit`. Say
how you would choose N: the downstream's limits, such as its rate limit or connection pool size.

## Cancellation with `AbortController`

An `AbortController` has a `signal` that you pass down, and an `abort()` method. Many APIs accept a signal:
`fetch`, `fs/promises` `readFile`, `node:timers/promises`, `events.once`, streams and `child_process`.

- `AbortSignal.timeout(ms)` gives a signal that aborts by itself after `ms` milliseconds.
- `AbortSignal.any([a, b])` aborts when any of the given signals aborts, such as a client disconnect **or** a
  timeout.
- In your own long-running code, check `signal.aborted` or call `signal.throwIfAborted()` between steps.

## Callbacks and promises

Older Node APIs take an error-first callback, `(err, result) => {}`. Use the promise versions (`node:fs/promises`,
`node:timers/promises`, `node:dns/promises`) or wrap a callback API with `util.promisify`. Don't mix the two
styles in one function, because an error thrown inside a callback escapes the surrounding `try`/`catch`.

## Worked example

Save as `promises.js`.

```js
const { setTimeout: sleep } = require('node:timers/promises');

const ok = (value, ms) => sleep(ms).then(() => value);
const fail = (message, ms) => sleep(ms).then(() => { throw new Error(message); });

// Run at most `limit` tasks at once; keep results in input order.
async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  let running = 0;
  let peak = 0;
  async function worker() {
    while (next < items.length) {
      const index = next++;            // safe: no await between the check and the increment
      running++;
      peak = Math.max(peak, running);
      try {
        results[index] = await fn(items[index]);
      } finally {
        running--;
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return { results, peak };
}

async function main() {
  try {
    await Promise.all([ok('a', 20), fail('b failed', 10), ok('c', 30)]);
  } catch (err) {
    console.log('all:', err.message);
  }

  const settled = await Promise.allSettled([ok('a', 10), fail('b failed', 20)]);
  console.log('allSettled:', settled.map((r) => r.status === 'fulfilled' ? r.value : r.reason.message));

  console.log('race:', await Promise.race([ok('slow', 50), ok('fast', 10)]));

  console.log('any:', await Promise.any([fail('x', 10), ok('first success', 30)]));
  try {
    await Promise.any([fail('x', 10), fail('y', 20)]);
  } catch (err) {
    console.log('any, all failed:', err.constructor.name, err.errors.map((e) => e.message));
  }

  const { results, peak } = await mapLimit([1, 2, 3, 4, 5, 6], 2, (n) => ok(n * 10, 10));
  console.log('mapLimit:', results, 'peak concurrency', peak);

  try {
    await sleep(1000, 'too slow', { signal: AbortSignal.timeout(50) });
  } catch (err) {
    console.log('timeout:', err.name, '/', err.cause?.name);
  }

  const controller = new AbortController();
  const pending = sleep(1000, 'never', { signal: controller.signal });
  controller.abort();
  await pending.catch((err) => console.log('manual abort:', err.name));

  async function forgotten() { throw new Error('nobody awaited me'); }
  process.once('unhandledRejection', (reason) => console.log('unhandledRejection:', reason.message));
  forgotten();
}

main();
```

Run `node promises.js`. Expected output:

```text
all: b failed
allSettled: [ 'a', 'b failed' ]
race: fast
any: first success
any, all failed: AggregateError [ 'x', 'y' ]
mapLimit: [ 10, 20, 30, 40, 50, 60 ] peak concurrency 2
timeout: AbortError / TimeoutError
manual abort: AbortError
unhandledRejection: nobody awaited me
```

The timers are far enough apart that the order is stable. The timed-out sleep rejects with an `AbortError` whose
`cause` is the signal's `TimeoutError`. Remove the `unhandledRejection` listener and run it again: the process
prints the error and exits with a non-zero code.

## Interview questions

These answers were run on Node.js 24.22.3.

**Q: A `throw` inside `new Promise(...)` becomes a rejection. Does a `throw` inside a `setTimeout` in the executor?**
No. The executor runs synchronously, so a `throw` there is caught and rejects the promise (`caught: thrown in
executor`). A timer callback runs later, outside the executor, so its `throw` is an uncaught exception: the process
printed `Error: thrown in a timer callback` and exited with code 1, and neither `.catch` nor the 50 ms timer ran.
Call `reject(err)` inside callbacks, or use promise-based APIs.

**Q: What's the difference between `.then(onOk, onFail)` and `.then(onOk).catch(onFail)`?**
The second argument to `.then` handles only a rejection of the **original** promise, not an error thrown by
`onOk`. When `onOk` threw, the second argument didn't run, and a following `.catch` caught `thrown in success
handler`. Prefer `.then(...).catch(...)`, or `try`/`catch` around `await`.

**Q: What do `Promise.all([])`, `Promise.any([])` and `Promise.race([])` do?**
`Promise.all([])` and `allSettled([])` fulfil at once with `[]`. `Promise.any([])` rejects immediately with
`AggregateError: All promises were rejected` and an empty `errors` array. `Promise.race([])` never settles: raced
against a 20 ms timer, the timer won. Guard against empty input when the list comes from user data.

**Q: What does a value returned from `.finally` do?**
Nothing: `Promise.resolve(1).finally(() => 2)` still fulfils with `1`. `finally` is for cleanup and passes the
original result through. A `throw` (or a rejected promise) from it does replace the result: the chain rejected with
`from finally`.

**Q: How do you resolve a promise from outside its executor?**
`Promise.withResolvers()` (ES2024) returns `{ promise, resolve, reject }`, so a timer or an event handler elsewhere
can settle it; the test awaited `resolved from outside`. It replaces the old pattern of copying `resolve` into an
outer variable inside `new Promise`.

**Q: What does `await { then(ok) { ok(42); } }` give?**
`42`. `await` and `Promise.resolve` treat any object with a callable `then` as a promise (a **thenable**) and call
that method. That's how promise libraries interoperate, and why returning an object with a `then` method from an
`async` function can behave unexpectedly.

## Practise it

**Practice:** Write `withTimeout(fn, ms)` that calls `fn(signal)` and rejects if it takes longer than `ms`, using
`AbortSignal.timeout`. Then write `retry(fn, { attempts, baseMs })` with exponential back-off that stops early
when its own signal aborts. Say which errors should not be retried.

## References
- [`Promise` (MDN)](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise)
- [`AbortSignal.timeout()` (MDN)](https://developer.mozilla.org/en-US/docs/Web/API/AbortSignal/timeout_static)
- [Timers promises API](https://nodejs.org/docs/latest-v24.x/api/timers.html)
- [`--unhandled-rejections` command-line option](https://nodejs.org/docs/latest-v24.x/api/cli.html)
