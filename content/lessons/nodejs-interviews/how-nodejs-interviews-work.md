**Baseline:** Node.js 24 (LTS) and TypeScript 7.0. **Who this is for:** developers preparing for a Node.js or
TypeScript backend interview at junior to senior level.

## What a Node.js interview checks

Most Node.js interview loops combine some of these rounds:

| Round | What it tests | Lessons in this track |
|---|---|---|
| Screening call | JavaScript core: equality, scope, closures, `this`, prototypes | Step 2 |
| Async deep dive | The event loop, promises, `async`/`await`, cancellation | Steps 3 and 4 |
| TypeScript round | Structural typing, narrowing, generics, what exists at run time | Step 5 |
| Tooling questions | ES modules and CommonJS, `package.json`, npm, testing | Step 6 |
| Coding round | Solving a problem in clean, correct TypeScript under time pressure | Step 7, and the Coding Interviews track |
| Backend and senior round | The thread pool, workers, streams, memory, API design, shutdown | Steps 8 and 9 |

The interviewer is rarely checking whether you memorised a definition. They want to know whether you understand
**why** Node behaves the way it does: one JavaScript thread, an event loop, and work handed to the operating
system or a thread pool. If you understand that model, you can predict behaviour you have not seen before.

## Know which Node and which TypeScript you are talking about

Node and TypeScript both move fast, and an answer that was right five years ago can now be wrong.

- **Node 24** is a Long-Term Support (LTS) line: in maintenance since 20 October 2026 and supported until 30 April
  2028. Node 26 became the active LTS line on 28 October 2026, and odd-numbered releases never become LTS. Teams
  usually run an LTS line in production. Say which version you mean when it matters.
- **Built-in tools that replaced packages:** `fetch`, `AbortController`, the `node:test` test runner,
  `node --watch`, and `node --env-file` for loading a `.env` file.
- **TypeScript in Node:** Node 24 runs `.ts` files directly by **stripping** the types. It does not check them.
  Type stripping became stable in Node 24.12. You still run `tsc` (or your editor) to find type errors.
- **ES modules** are the standard module system. CommonJS still runs everywhere, and since Node 22.12 a CommonJS
  file can `require()` most ES modules.

When a detail depends on the version, say so: "Since Express 5, a rejected promise from an `async` handler goes
to the error handler automatically", or "In an ES module there is no `__dirname`; I use `import.meta.dirname`".

## A structure for every answer

Use four short moves, and stop when the question is answered:

1. **Define it in one sentence.** Say what the thing is or does.
2. **Show it.** Give a tiny example, a line of code, or a diagram you would draw.
3. **Give the trade-off or trap.** When would you not use it? What goes wrong?
4. **Connect it to experience.** Mention a real bug, a measurement or a design choice, if you have one. If you
   don't, describe how you would verify it.

### Weak and strong answers to the same question

**Question:** "Is Node.js single-threaded?"

**Weak:** "Yes, Node is single-threaded, so it can't use more than one core."

**Strong:** "Your JavaScript runs on one main thread, with one event loop. Network I/O is non-blocking: the
operating system tells libuv when a socket is ready, so one thread can serve thousands of connections. Some work,
like most file system calls, `dns.lookup`, and some `crypto` and `zlib` functions, runs on libuv's thread pool,
which has four threads by default. So Node isn't single-threaded, but **your code** is. The trap is CPU-heavy
work: a 200 ms JSON parse blocks every other request for 200 ms. For that I use `worker_threads`, or I run
several processes behind a load balancer to use all cores. In one service, p99 latency jumped whenever a report
was generated. Moving the report to a worker fixed it."

The strong answer is longer, but every sentence carries a fact, a reason or evidence.

## JavaScript, TypeScript or Node?

Many questions sit on a boundary, and naming the boundary is part of a good answer:

- **JavaScript (the language):** closures, `this`, prototypes, promises, the microtask queue.
- **TypeScript (the compiler):** types, narrowing, generics. Types are **erased**, so they don't exist at run
  time and can't validate input.
- **Node (the runtime):** the event loop phases, `process.nextTick`, libuv, streams, `worker_threads`, modules.

For example, "Why does `setImmediate` exist?" is a Node question. Browsers don't have it.

## When you don't know

Say what you do know, reason from it, and say how you would check. For example: "I haven't used
`AsyncLocalStorage` directly, but I know it carries context across `await`, so I'd expect it to be how request
IDs reach the logger without passing them everywhere. I'd check the `node:async_hooks` documentation." Interviewers
reward honest reasoning far more than a confident guess that turns out wrong.

## Practise it

**Practice:** Answer these three questions aloud, using the four moves, in under two minutes each. Record
yourself and check that each answer has a definition, an example and a trade-off.

1. What is the difference between `==` and `===`?
2. What happens when a promise rejects and nothing handles it?
3. What is the difference between `unknown` and `any` in TypeScript?

## References
- [Node.js releases and LTS schedule](https://nodejs.org/en/about/previous-releases)
- [Node.js 24 API documentation](https://nodejs.org/docs/latest-v24.x/api/)
- [Node.js: running TypeScript natively](https://nodejs.org/docs/latest-v24.x/api/typescript.html)
- [TypeScript handbook](https://www.typescriptlang.org/docs/handbook/intro.html)
