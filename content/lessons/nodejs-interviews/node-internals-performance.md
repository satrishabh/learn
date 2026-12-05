**Baseline:** Node.js 24. **Prerequisites:** the event loop (step 3); promises (step 4).

Senior Node.js interviews move from "what does this print" to "why is the service slow, and how do you find
out". Answer with the architecture in mind: what runs on the main thread, what runs elsewhere, and where data
waits.

## The pieces of Node

- **V8** compiles and runs your JavaScript, and manages the JavaScript heap and its garbage collector.
- **libuv** provides the event loop, non-blocking network I/O through the operating system (epoll, kqueue or
  IOCP), and a **thread pool** for work that has no non-blocking system API.
- **Node's core modules** (`fs`, `net`, `http`, `crypto`, `stream`) connect the two.

## The libuv thread pool

The thread pool has **4 threads by default**. Set `UV_THREADPOOL_SIZE` in the environment before the process
starts to change it; setting it from inside the program is not guaranteed to work. According to the Node
documentation, these use the pool:

- all `fs` APIs, except the file watchers and the explicitly synchronous ones;
- asynchronous `crypto` functions such as `pbkdf2`, `scrypt`, `randomBytes` and `generateKeyPair`;
- `dns.lookup()`, which is what `http.get('http://example.com')` uses to resolve a host name;
- all asynchronous `zlib` APIs.

Network sockets don't use the pool. **Trap:** because the pool is shared, four slow `scrypt` password hashes can
delay unrelated file reads and DNS lookups. The symptom is high latency with low CPU on the main thread.

## What blocks the event loop

Anything synchronous that takes a long time delays **every** request, timer and I/O callback:

- `*Sync` APIs such as `fs.readFileSync` and `crypto.pbkdf2Sync` in a request path (fine at start-up);
- `JSON.parse` or `JSON.stringify` of a multi-megabyte payload;
- a regular expression with catastrophic backtracking on user input (**ReDoS**). On Node 24.22.3, once V8 had
  compiled the regex, `/(a+)+b/.test('a'.repeat(26) + '!')` took about a second and 28 characters took three to
  four: each extra character roughly doubles the time, all of it with the event loop blocked. A regex's first
  execution runs in V8's slower regex interpreter, so a cold first call with 26 characters took about 5.6 seconds.
  Java's engine has handled this particular pattern quickly since JDK 9 (under 1 ms on JDK 21), so don't assume one
  platform's regex behaviour from another's;
- large loops, sorts, or synchronous compression.

**How to find it:** measure event-loop delay with `perf_hooks.monitorEventLoopDelay()`, record a CPU profile with
`node --cpu-prof` or the inspector (`node --inspect`, then Chrome DevTools), and look for the long synchronous
function. **How to fix it:** split the work into chunks, stream instead of buffering, or move it to a worker.

## `worker_threads`, `cluster` or `child_process`?

| Tool | What it creates | Use it for |
|---|---|---|
| `worker_threads` | A thread in the same process, with its own V8 isolate and event loop | CPU-heavy JavaScript: parsing, image work, hashing |
| `cluster` | Several Node processes that share one server port | Using all cores for an HTTP server on one machine |
| `child_process` | Any separate program (`spawn`, `execFile`, `fork`) | Running other tools, or isolating risky work |

Workers communicate with `postMessage`, which copies data (structured clone), or by transferring an
`ArrayBuffer`, or by sharing a `SharedArrayBuffer`. Starting a worker is expensive, so use a pool of them for many
small tasks. In containers, many teams skip `cluster` and run one process per container, scaled by the
orchestrator.

**Trap:** `exec` runs a shell, so passing user input to it allows command injection. Use `execFile` or `spawn`
with an array of arguments.

## Streams and back-pressure

A stream processes data in chunks, so memory use stays flat however large the input is. There are four kinds:
`Readable`, `Writable`, `Duplex` and `Transform`.

**Back-pressure** is how a fast producer is slowed down to the speed of a slow consumer. Each stream buffers up
to its `highWaterMark` (16 KiB for byte streams and 16 objects in object mode, by default in Node 24).
`writable.write()` returns `false` when the buffer is full. The producer must then stop and wait for the `'drain'`
event. If it ignores `false`, the data piles up in memory.

Use `pipeline` from `node:stream/promises`. It handles back-pressure, forwards an error from any stage, and
destroys all the streams on failure. The older `.pipe()` handles back-pressure but doesn't forward errors or close
the other streams when one fails, so file descriptors and sockets can leak.

## Memory leaks

V8's garbage collector frees objects that nothing reachable refers to. A leak in Node is almost always something
that **stays reachable** by mistake:

- a cache or `Map` with no size limit or expiry;
- event listeners added per request and never removed (Node warns with `MaxListenersExceededWarning` when one
  emitter has more than 10 listeners for an event);
- timers and intervals never cleared, holding their closures;
- closures that capture a large object when they only need one field;
- promises that never settle, each holding its context.

**How to find it:** watch `heapUsed` from `process.memoryUsage()` over time. Take heap snapshots (Chrome DevTools,
`v8.writeHeapSnapshot()`, or `node --heapsnapshot-signal=SIGUSR2`), take another after more traffic, and compare
them: look for object counts that only grow, and follow the retainer path to the root. Creating a snapshot pauses
the process and needs memory about twice the heap size, so do it on one instance taken out of the load balancer.
`--max-old-space-size` raises the heap limit; it postpones a crash but doesn't fix a leak.

## Worked example

Save as `loop-health.js`. It shows a blocked timer, a worker thread, and back-pressure.

```js
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');
const { Readable, Writable } = require('node:stream');
const { pipeline } = require('node:stream/promises');

function sumTo(n) {
  let total = 0;
  for (let i = 1; i <= n; i++) total += i;
  return total;
}

if (!isMainThread) {
  parentPort.postMessage(sumTo(workerData)); // runs on the worker's own thread and event loop
} else {
  main();
}

function blockFor(ms) {
  const end = performance.now() + ms;
  while (performance.now() < end) {} // synchronous: nothing else can run
}

async function main() {
  // 1. Blocking the loop delays every timer and request.
  const start = performance.now();
  await new Promise((resolve) => {
    setTimeout(() => {
      console.log('timer due after 10 ms ran after at least 200 ms:', performance.now() - start >= 200);
      resolve();
    }, 10);
    blockFor(200);
  });

  // 2. Move CPU-heavy work to a worker thread.
  const result = await new Promise((resolve, reject) => {
    const worker = new Worker(__filename, { workerData: 10_000_000 });
    worker.once('message', resolve);
    worker.once('error', reject);
  });
  console.log('worker result:', result);

  // 3. Back-pressure: write() returns false once the buffer reaches highWaterMark.
  const slowSink = new Writable({
    objectMode: true,
    highWaterMark: 2,
    write(chunk, encoding, callback) { setTimeout(callback, 5); },
  });
  console.log('write() returns:', [1, 2, 3].map((n) => slowSink.write(n)));
  await new Promise((resolve) => slowSink.once('drain', resolve));
  console.log('drain: the buffer emptied, safe to write again');
  slowSink.end();

  // pipeline() respects back-pressure for you and forwards errors from every stage.
  let produced = 0;
  let maxAhead = 0;
  let consumed = 0;
  async function* numbers() {
    for (let i = 0; i < 100; i++) {
      produced++;
      maxAhead = Math.max(maxAhead, produced - consumed);
      yield i;
    }
  }
  const sink = new Writable({
    objectMode: true,
    highWaterMark: 4,
    write(chunk, encoding, callback) { consumed++; setTimeout(callback, 1); },
  });
  await pipeline(Readable.from(numbers()), sink);
  console.log(`pipeline consumed ${consumed} items; the producer was never more than ${maxAhead} ahead`);
}
```

Run `node loop-health.js`. Expected output:

```text
timer due after 10 ms ran after at least 200 ms: true
worker result: 50000005000000
write() returns: [ true, false, false ]
drain: the buffer emptied, safe to write again
pipeline consumed 100 items; the producer was never more than 4 ahead
```

The second write already returns `false`, because two objects fill a buffer with a `highWaterMark` of 2. The
example ignores that once, on purpose, to show the signal. In the pipeline, the generator is only asked for the
next item when there is room, so it stays a few items ahead however many it could produce. The exact number
depends on the buffer sizes of both streams.

## Interview questions

These answers were run on Node.js 24.22.3, on a 12-core Windows machine.

**Q: Eight `crypto.pbkdf2` calls start at once. Why do they finish in two batches?**
Async `crypto`, `zlib`, `fs` and `dns.lookup` work runs on the **libuv threadpool**, which has 4 threads by
default. Eight 200,000-iteration hashes finished in two batches: over three runs, four at about 170 to 230 ms and
the other four at about 370 to 530 ms. With `UV_THREADPOOL_SIZE=8`, all eight ran at once but each took longer, and
the last finished at about 400 to 425 ms: about the same as the second batch, sometimes a little sooner. More threads
help only when there are idle cores and the pool is the bottleneck. Set the variable before Node starts, and
measure. Network sockets don't use the pool.

**Q: What does `MaxListenersExceededWarning` mean?**
An emitter got an 11th listener for one event: `Possible EventEmitter memory leak detected. 11 data listeners added
to [EventEmitter]. MaxListeners is 10.` It's a warning, not an error. Usually it's a real leak, a listener added
per request and never removed. Raise the limit with `setMaxListeners` only when many listeners are intended.

**Q: What happens to an `ArrayBuffer` you pass in the transfer list of `postMessage`?**
Ownership moves to the worker without copying, and the sender's buffer is detached: its `byteLength` was `0`
afterwards. That's the fast way to hand large binary data to a worker. Without the transfer list, the data is
copied.

**Q: A worker thread throws. Does the main process crash?**
No. The error arrives as the worker's `'error'` event (`main got worker error: worker blew up`), the worker exits
with code 1, and the main thread keeps running. Listen for `'error'` and `'exit'` and restart the worker, or a pool
silently shrinks.

**Q: Why does a stack trace show only 10 frames?**
`Error.stackTraceLimit` defaults to `10`, so an error thrown 50 calls deep showed 10 frames. Raise it while debugging
(`Error.stackTraceLimit = 50`, or `node --stack-trace-limit=50`); capturing deep stacks costs time on every error.

**Q: How do you profile CPU use without attaching DevTools?**
Start Node with `--cpu-prof` (optionally `--cpu-prof-dir=prof`). It wrote a `CPU.<date>.<time>.<pid>...cpuprofile`
file when the process exited, which DevTools' Performance panel can open. Profile a realistic load for long enough to
see where time goes.

## Practise it

**Practice:** Write a script that hashes 8 passwords with `crypto.scrypt` at once and measures when each finishes.
Run it with the default pool, then with `UV_THREADPOOL_SIZE=8`, and explain the difference. Then explain why an
HTTP request to a slow upstream API would not be affected in the same way.

## References
- [Don't block the event loop (or the worker pool)](https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop)
- [`UV_THREADPOOL_SIZE` and other environment variables](https://nodejs.org/docs/latest-v24.x/api/cli.html)
- [Worker threads](https://nodejs.org/docs/latest-v24.x/api/worker_threads.html)
- [Cluster](https://nodejs.org/docs/latest-v24.x/api/cluster.html)
- [Back-pressuring in streams](https://nodejs.org/en/learn/modules/backpressuring-in-streams)
- [Using heap snapshots](https://nodejs.org/en/learn/diagnostics/memory/using-heap-snapshot)
