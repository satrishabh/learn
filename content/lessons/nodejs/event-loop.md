**Baseline:** Node.js 24. **Prerequisites:** JavaScript functions and callbacks, and running a file with
`node file.mjs`.

## What you will learn
You will learn how one JavaScript thread serves thousands of connections, in which order Node runs your
callbacks, and how to tell when your own code is blocking the loop.

## One thread, many waits
Node runs all your JavaScript on **one main thread**. When your code starts I/O, such as reading a file,
querying a database or waiting for a socket, Node hands the wait to **libuv**, its C library, and your code
carries on. When the I/O finishes, libuv queues your callback, and the **event loop** runs it once the thread is
free.

Network sockets use the operating system's own notification system, so they need no extra threads. Some work has
no non-blocking OS interface: file system calls, `dns.lookup`, and the async forms of `crypto.pbkdf2`,
`crypto.scrypt` and `zlib`. libuv runs those on a small **thread pool**, with 4 threads by default
(`UV_THREADPOOL_SIZE` changes it). Eight slow file reads at once therefore queue behind each other.

This design is why Node is good at I/O-heavy services, such as APIs that mostly wait on databases, and poor at
long calculations on the main thread.

## The order callbacks run in
Each turn of the loop runs through **phases**. The ones you meet most are:

| Phase | Runs |
|---|---|
| timers | `setTimeout` and `setInterval` callbacks whose delay has passed |
| poll | I/O callbacks, such as a finished file read or an incoming request; waits here when idle |
| check | `setImmediate` callbacks |
| close | close events, such as `socket.on('close')` |

Between callbacks, Node drains two queues completely: first `process.nextTick` callbacks, then promise
callbacks (**microtasks**). So a `.then` callback runs before any timer, even a zero-delay one.

Traps:
- A timer's delay is a minimum, not a promise. `setTimeout(fn, 10)` runs after **at least** 10 ms, and later if
  the thread is busy.
- In the main module, the order of `setTimeout(fn, 0)` and `setImmediate(fn)` isn't fixed. Inside an I/O
  callback, `setImmediate` always runs first, because the check phase comes straight after poll.
- At the top level of an ES module, promise callbacks run before `nextTick` callbacks. In CommonJS it's the other
  way round. Never write code that depends on that order.
- A microtask that keeps queuing microtasks starves the loop as surely as a busy `while` loop.

## Keep the loop free
While a callback runs, nothing else does: no other request, no timer, no I/O callback. A 200 ms JSON parse or
`bcrypt` hash on the main thread adds 200 ms to **every** request waiting behind it.

- **Measure.** `monitorEventLoopDelay()` from `node:perf_hooks` records how late the loop runs. Export its p99
  as a metric, and alert when it grows.
- **Use async APIs.** In request handlers, avoid `readFileSync`, `crypto.pbkdf2Sync` and other `...Sync`
  calls. They are fine at start-up.
- **Split or move CPU work.** Break a long loop into chunks and yield with `await setImmediate()` from
  `node:timers/promises`, or move it to a worker thread (see "Streams, worker threads and performance").

## Worked example
Save as `loop-demo.mjs` and run `node loop-demo.mjs`. Part 1 shows the order of callbacks. Part 2 blocks the
thread for 200 ms and shows the effect on a timer.

```javascript
import { readFile } from 'node:fs';
import { monitorEventLoopDelay } from 'node:perf_hooks';

const lag = monitorEventLoopDelay({ resolution: 10 }); // samples every 10 ms
lag.enable();

// 1. Order: synchronous code, then queued microtasks, then the loop's phases.
console.log('A: synchronous code runs first');
setTimeout(() => {
  console.log('E: timer callback');
  // Start the file read here, not at the top level: a top-level timer and an I/O callback can finish in either
  // order, depending on how fast the read completes.
  readFile(import.meta.filename, () => {
    // Inside an I/O callback, setImmediate always runs before a zero-delay timer.
    setTimeout(() => console.log('G: timer set in I/O callback'), 0);
    setImmediate(() => {
      console.log('F: immediate set in I/O callback');
      setTimeout(blockingDemo, 50); // let the lag monitor take a few samples first
    });
  });
}, 0);
Promise.resolve().then(() => console.log('C: promise callback'));
process.nextTick(() => console.log('D: nextTick callback'));
console.log('B: still synchronous');

// 2. Blocking: a busy loop delays every other callback.
function busyWait(ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) {} // nothing else can run until this returns
}

function blockingDemo() {
  const start = Date.now();
  setTimeout(() => {
    console.log(`H: 10 ms timer ran after 200 ms or more: ${Date.now() - start >= 200}`);
    setTimeout(() => {
      lag.disable();
      console.log(`I: worst event-loop delay over 150 ms: ${lag.max / 1e6 > 150}`);
    }, 50);
  }, 10);
  busyWait(200);
}
```

Expected output:

```text
A: synchronous code runs first
B: still synchronous
C: promise callback
D: nextTick callback
E: timer callback
F: immediate set in I/O callback
G: timer set in I/O callback
H: 10 ms timer ran after 200 ms or more: true
I: worst event-loop delay over 150 ms: true
```

Both synchronous lines print before any callback. The promise callback runs before the `nextTick` callback
because this is an ES module. The file is read only after the timer has fired, so E always comes before F; if
both were started at the top level, their order would depend on how quickly the read finished. The 10 ms timer waited for the whole 200 ms busy loop, and the lag monitor
recorded the stall. `lag.max` is in nanoseconds, hence the division by `1e6`.

## Practice and self-review
- Rewrite part 1 as CommonJS in `order.cjs`, with `require` and `__filename`, and run it. Which two lines swap?
- Replace `busyWait(200)` with an `async` function that awaits `setImmediate()` from `node:timers/promises`
  every 20 ms of work. What happens to the H line, and why?
- Start eight `crypto.pbkdf2` calls at once, each with 500,000 iterations, and time each one. Then set
  `UV_THREADPOOL_SIZE=8` and run again. Explain the difference.
- A colleague says "`async` functions run on another thread". Use this lesson to explain why that is wrong.

## References
- [The Node.js event loop](https://nodejs.org/en/learn/asynchronous-work/event-loop-timers-and-nexttick)
- [Don't block the event loop](https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop)
- [perf_hooks: monitorEventLoopDelay](https://nodejs.org/docs/latest-v24.x/api/perf_hooks.html#perf_hooksmonitoreventloopdelayoptions)
