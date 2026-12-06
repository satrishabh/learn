**Baseline:** Node.js 24. **Prerequisites:** "The event loop", "Promises and async/await" and "npm and
production readiness".

## What you will learn
You will process large data with streams in constant memory, handle backpressure and errors with `pipeline`,
move CPU-heavy work to worker threads, and find out where time goes before you optimise.

## Streams and backpressure
A stream moves data in **chunks**, so a 5 GB log file never sits in memory at once. There are four kinds:
**Readable** (a file being read, an HTTP request body), **Writable** (a file being written, an HTTP response),
**Duplex** (a socket) and **Transform** (gzip, or your own parser).

**Backpressure** is how a slow consumer slows down a fast producer. `writable.write()` returns `false` when the
writable's buffer is full. The producer should then stop and wait for the `drain` event. If you ignore it, the
buffer grows until the process runs out of memory. You rarely handle this by hand:

- `pipeline()` from `node:stream/promises` connects the stages, respects backpressure, and returns a promise.
  If any stage fails, it destroys every stream and rejects, so no file handles leak.
- Avoid chaining `.pipe()` calls. `.pipe()` does not forward errors, so a failed read can leave the write stream
  open.
- A stage can be an `async function*` that reads `source` with `for await` and `yield`s new chunks. It is the
  simplest way to write a transform.
- `Readable.from(iterable)` turns an array or a generator into a stream.

Traps:
- **Chunks are not lines.** A file chunk can end in the middle of a line. Use `node:readline` to split lines
  correctly.
- **Chunk size matters.** Each chunk costs some overhead in every stage. Pushing 200,000 tiny strings through
  gzip, one per line, took about 8.7 s on our test machine. Grouping them into chunks of about 64 KB cut that to
  about 0.35 s.

## Worker threads for CPU work
Async code doesn't help with computation. Hashing, image resizing or parsing a 50 MB JSON document still runs on
the one main thread and freezes every request. A **worker thread** runs JavaScript on another thread with its own
event loop and its own heap.

- Send data with `workerData` or `postMessage`. Values are copied with the structured clone algorithm. Large
  `ArrayBuffer`s can be **transferred** instead, which moves them without copying.
- Starting a worker takes time and memory, so don't start one per request. Keep a fixed pool of workers, sized to
  the CPU cores you have. A library such as piscina manages the pool and its queue.
- Workers are for CPU work. For I/O, the main thread is already efficient.

To use more cores for request handling, run more processes: more container replicas, or `node:cluster` on a
single machine.

## Measure before you optimise
- `performance.eventLoopUtilization()` and `monitorEventLoopDelay()` (from "The event loop") show *whether* the
  loop is busy or blocked.
- `node --cpu-prof app.mjs` writes a `.cpuprofile` file when the process exits. Open it in the Performance panel
  of Chrome DevTools to see *which functions* use the time.
- `node --inspect app.mjs` lets DevTools attach to a running process for CPU profiles and heap snapshots. Never
  expose the inspector port outside your machine: anyone who reaches it can run code in your process.

Optimise the biggest cost you measured, then measure again.

## Worked example
Save as `stream-demo.mjs` and run `node stream-demo.mjs`. Part 1 writes 200,000 log lines through gzip and reads
them back. Part 2 runs the same password hash on the main thread and then in a worker, while a 10 ms timer tries
to tick. The same file is the worker's code, picked with `isMainThread`.

```javascript
import { createReadStream, createWriteStream, statSync } from 'node:fs';
import { pbkdf2Sync } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGunzip, createGzip } from 'node:zlib';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

const hash = (password) => pbkdf2Sync(password, 'salt', 600_000, 32, 'sha256').toString('hex');

if (!isMainThread) {
  parentPort.postMessage(hash(workerData)); // runs on the worker's own thread
} else {
  await streamDemo();
  await workerDemo();
}

// Part 1: a pipeline with constant memory, whatever the input size.
async function* logLines(count) {
  for (let i = 1; i <= count; i++) {
    yield `${i % 1000 === 0 ? 'ERROR' : 'INFO'} request ${i} served\n`;
  }
}

async function streamDemo() {
  const file = join(tmpdir(), 'access.log.gz');
  let lines = 0;
  let bytes = 0;
  await pipeline(
    Readable.from(logLines(200_000)),
    async function* (source) {           // a transform: group tiny lines into ~64 KB chunks
      let chunk = '';
      for await (const line of source) {
        lines++;
        chunk += line;
        if (chunk.length >= 64 * 1024) {
          bytes += chunk.length;
          yield chunk;
          chunk = '';
        }
      }
      bytes += chunk.length;
      if (chunk) yield chunk;
    },
    createGzip(),
    createWriteStream(file),
  );
  const mb = (n) => (n / 1e6).toFixed(1);
  console.log(`wrote ${lines} lines: ${mb(bytes)} MB of text, ${mb(statSync(file).size)} MB gzipped`);

  // Read it back line by line; readline rejoins lines split across chunks.
  let errors = 0;
  const rl = createInterface({ input: createReadStream(file).pipe(createGunzip()) });
  for await (const line of rl) if (line.startsWith('ERROR')) errors++;
  console.log(`error lines: ${errors}`);

  try {
    await pipeline(createReadStream(join(tmpdir(), 'missing.log')), createGzip(), createWriteStream(file + '.copy'));
  } catch (err) {
    console.log(`pipeline failed cleanly: ${err.code}`);
  }
}

// Part 2: CPU work blocks the loop on the main thread, but not in a worker.
async function ticksDuring(work) {
  let ticks = 0;
  const timer = setInterval(() => ticks++, 10);
  await work();
  clearInterval(timer);
  return ticks;
}

async function workerDemo() {
  const onMain = await ticksDuring(async () => hash('s3cret'));
  const inWorker = await ticksDuring(
    () => new Promise((resolve, reject) => {
      const worker = new Worker(new URL(import.meta.url), { workerData: 's3cret' });
      worker.once('message', resolve);
      worker.once('error', reject);
    }),
  );
  console.log(`timer ticks while hashing on the main thread: ${onMain}`);
  console.log(`timer ticks while hashing in a worker: more than 5? ${inWorker > 5}`);
}
```

Expected output:

```text
wrote 200000 lines: 5.3 MB of text, 0.5 MB gzipped
error lines: 200
pipeline failed cleanly: ENOENT
timer ticks while hashing on the main thread: 0
timer ticks while hashing in a worker: more than 5? true
```

The missing input file made `pipeline` reject with `ENOENT`, and it closed the gzip and write streams for you.
While `pbkdf2Sync` ran on the main thread, the timer could not tick even once. In the worker, the same hash left
the main loop free.

## Practice and self-review
- Replace the grouping transform with one that yields each `line` unchanged. Time both versions. What does the
  difference tell you about chunk size?
- Rewrite part 1 with `.pipe()` calls and the missing input file. What happens to the error, and to the output
  file?
- Run `node --cpu-prof stream-demo.mjs` and open the profile in Chrome DevTools. Which function takes the most
  time?
- Hash 20 passwords by starting a new `Worker` for each one, then with a pool of four workers that you reuse.
  Compare the total time.
- When would you scale with more container replicas instead of worker threads?

## References
- [Node.js streams API](https://nodejs.org/docs/latest-v24.x/api/stream.html)
- [Backpressuring in streams](https://nodejs.org/en/learn/modules/backpressuring-in-streams)
- [Worker threads](https://nodejs.org/docs/latest-v24.x/api/worker_threads.html)
- [Profiling Node.js applications](https://nodejs.org/en/learn/getting-started/profiling)
