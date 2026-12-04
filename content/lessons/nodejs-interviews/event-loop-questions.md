**Baseline:** Node.js 24. **Prerequisites:** JavaScript core (step 2); callbacks and promises.

"What does this code print?" is the most common Node.js interview question. A strong answer names the queues and
says which orderings Node **guarantees** and which it doesn't.

## The model in one paragraph

Your JavaScript runs on one thread, on a **call stack**. When the stack is empty, Node runs the queued
**microtasks**, then lets the **event loop** pick the next callback. The event loop is provided by libuv. It goes
round a fixed set of **phases**, and each phase has its own queue of callbacks. After **every** callback, Node
drains the microtasks again before it runs anything else.

## The two microtask queues

Node has two queues that run as soon as the current JavaScript finishes, before any timer or I/O callback:

1. **The `process.nextTick` queue.** Node's own queue.
2. **The microtask queue.** V8's queue for promise jobs (`.then`, `await` continuations) and `queueMicrotask`.

In a **CommonJS** script, the nextTick queue runs first, then the microtask queue. Both are drained completely,
including any jobs added while draining. A `nextTick` scheduled **inside** a promise job runs after the promise
jobs already queued.

**Trap:** the order between the two queues depends on the module system. An **ES module** is itself evaluated as
part of a promise job, so at its top level promise callbacks run **before** `nextTick` callbacks. The Node
documentation describes both cases. Code that depends on the order between `nextTick` and promises is fragile;
prefer `queueMicrotask` if you need a microtask.

**Trap:** a recursive `process.nextTick` (or a promise chain that keeps adding jobs) starves the event loop. No
I/O or timer callback can run until the queues are empty.

## The event loop phases

Each turn of the loop goes through these phases, in this order:

| Phase | What runs there |
|---|---|
| **timers** | `setTimeout` and `setInterval` callbacks whose time has come |
| **pending callbacks** | Some system callbacks deferred from the previous turn, such as certain TCP errors |
| **idle, prepare** | Internal use only |
| **poll** | Retrieve new I/O events and run their callbacks; wait here for I/O if nothing else is due |
| **check** | `setImmediate` callbacks |
| **close callbacks** | `'close'` events, such as `socket.on('close')` |

A timer's delay is a **minimum**, not an exact time. The callback runs in the first timers phase after the delay
has passed, and only when the stack is free. In Node, a delay of 0 (or anything below 1) is treated as 1 ms.

## `setTimeout(fn, 0)` versus `setImmediate(fn)`

This is the classic trick question, and the honest answer has two parts:

- **In the main script, the order is not guaranteed.** It depends on whether 1 ms has passed by the time the loop
  enters the timers phase, which depends on how busy the machine is. Running a two-line script 30 times on one
  machine printed `immediate` first 28 times and `timeout` first twice.
- **Inside an I/O callback, `setImmediate` always runs first.** The I/O callback runs in the poll phase, and the
  check phase comes next in the same turn. The timer has to wait for the next timers phase.

So: use `setImmediate` to run something after the current I/O callbacks, and don't write code that depends on
the main-script order.

## What interviewers ask next

- **"Why does `process.nextTick` exist?"** To run a callback after the current operation but before any I/O. Node
  APIs use it so that events emitted by a constructor can still be caught by listeners attached on the next line.
  The name is misleading: it runs before the next turn of the loop, not on it.
- **"Does `await` block the thread?"** No. It pauses the `async` function and returns control. The rest of the
  function runs later as a microtask. Only synchronous code blocks the thread.
- **"Is `await somePromise` the same as `.then`?"** The continuation is scheduled as a microtask in both cases.
  `await` also makes `try`/`catch` work for asynchronous errors.
- **"Where do `fs` callbacks run?"** The work runs on the libuv thread pool, and the callback runs on the main
  thread in the poll phase (step 8).

## Worked example

Save as `event-loop.js`. It is a CommonJS script, so the nextTick queue runs first.

```js
const fs = require('node:fs');

console.log('1 synchronous code runs first');

process.nextTick(() => console.log('3 process.nextTick queue'));
Promise.resolve().then(() => {
  console.log('4 promise job');
  process.nextTick(() => console.log('6 nextTick queued inside a promise job'));
});
queueMicrotask(() => console.log('5 queueMicrotask, same queue as promise jobs'));

fs.readFile(__filename, () => {
  console.log('7 I/O callback (poll phase)');
  setTimeout(() => console.log('10 setTimeout 0, next timers phase'), 0);
  setImmediate(() => console.log('9 setImmediate, check phase of this loop turn'));
  process.nextTick(() => console.log('8 nextTick runs before the loop moves on'));
});

console.log('2 still synchronous');
```

Run `node event-loop.js`. Expected output:

```text
1 synchronous code runs first
2 still synchronous
3 process.nextTick queue
4 promise job
5 queueMicrotask, same queue as promise jobs
6 nextTick queued inside a promise job
7 I/O callback (poll phase)
8 nextTick runs before the loop moves on
9 setImmediate, check phase of this loop turn
10 setTimeout 0, next timers phase
```

Every line in this output is guaranteed. The example deliberately puts the `setTimeout` and `setImmediate` inside
the I/O callback. Move them to the top level of the script and their order can change from run to run.

## Interview questions

These answers were run on Node.js 24.22.3.

**Q: `async function f() { log(1); await null; log(3); }` is called, then `log(2)` runs. What's the order?**
`1, 2, 3`. An `async` function runs synchronously up to its first `await`, even when the awaited value isn't a
promise; the rest is queued as a microtask, so the caller's `log(2)` runs first.

**Q: Can a `try`/`catch` around `g()` catch an error thrown inside `async function g`?**
Not without `await`. An `async` function never throws to its caller; a `throw` inside it becomes a rejected
promise. The `try`/`catch` stayed silent and `.catch` received the error (`inside async`). Write
`try { await g(); } catch ...` instead.

**Q: What happens to a promise rejection that nobody handles?**
Since Node 15, the process crashes: an unhandled `Promise.reject(new Error(...))` printed the error and exited with
code 1, before a 50 ms timer could run. The default is `--unhandled-rejections=throw`. Attach a `.catch` to every
promise you don't `await`, and log `process.on('unhandledRejection')` as a last resort, not a fix.

**Q: What does `setTimeout(fn, 2 ** 31)` do?**
It fires almost immediately. Delays above 2^31 − 1 ms (about 24.8 days) don't fit in a 32-bit integer, so Node
printed `TimeoutOverflowWarning: 2147483648 does not fit into a 32-bit signed integer. Timeout duration was set to
1.`, and the callback ran after 3 ms. Schedule long waits with a job scheduler, or chain shorter timers.

**Q: Why doesn't a script with a `setInterval` ever exit, and how do you change that?**
An active timer keeps the event loop alive. Calling `.unref()` on it tells Node not to wait for it: a script with an
unref'd one-second interval printed `main done` and exited with code 0 before the first tick. Use it for background
housekeeping, such as metrics flushes, that shouldn't hold the process open.

**Q: In an ES module, `await` waits on a promise that never settles. What happens?**
Nothing is left to keep the loop alive, so Node exits with code 13 and prints `Warning: Detected unsettled top-level
await`, pointing at the line. In CommonJS, the same pending promise just lets the process exit with code 0, because
a pending promise alone doesn't keep the loop running.

## Practise it

**Practice:** Before running it, write down what this prints, then check: a top-level `setTimeout` of 0, a
`setImmediate`, a resolved promise whose `.then` calls `process.nextTick`, and two `console.log` calls. Mark each
line as "guaranteed" or "may vary". Then rename the file to `.mjs` and explain what changes.

## References
- [The Node.js event loop, timers and `process.nextTick()`](https://nodejs.org/en/learn/asynchronous-work/event-loop-timers-and-nexttick)
- [`process.nextTick()` and `queueMicrotask()`](https://nodejs.org/docs/latest-v24.x/api/process.html)
- [Timers](https://nodejs.org/docs/latest-v24.x/api/timers.html)
