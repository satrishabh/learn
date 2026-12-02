**Baseline:** Node.js 24 and TypeScript 7.0. **Prerequisites:** the earlier steps in this track.

Reading answers isn't the same as giving them. This lesson is a 45-minute mock interview you can run alone or
with a friend, a way to score it, and a two-week plan.

## How to run the mock

- Set a timer and answer **aloud**. If you can, record yourself, or ask a friend to read the questions and use
  the notes below to probe.
- Don't look anything up. When you're unsure, reason aloud and say how you'd check. That's part of the test.
- For "what does this print" questions, say which lines are guaranteed and which may vary.
- After each answer, score it straight away, using the rubric below.

## Part 1: JavaScript core (10 minutes)

| Question | A strong answer mentions |
|---|---|
| `==` or `===`? | Coercion rules; `null == undefined`; `===` by default; `Object.is` for `NaN` and `-0` |
| What is a closure? | A function plus the variables in scope; sees current values; `var` vs `let` in loops; memory it retains |
| How is `this` decided? | `new`, explicit, implicit, default; strict mode; arrow functions; losing `this` in a callback |
| What is the temporal dead zone? | `let`/`const`/`class` hoisted but not initialised; `ReferenceError`; `var` gives `undefined` |

## Part 2: async and the event loop (10 minutes)

| Question | A strong answer mentions |
|---|---|
| Walk me through the event loop | Call stack; nextTick and microtask queues drained after each callback; timers, poll, check, close phases |
| `setTimeout(fn, 0)` or `setImmediate`? | Not guaranteed in the main script; `setImmediate` first inside an I/O callback |
| `Promise.all`, `allSettled`, `race`, `any`? | Fail-fast vs all results; first settled vs first fulfilled; `AggregateError`; nothing is cancelled |
| What happens to an unhandled rejection? | Default mode `throw` since Node 15; the process exits; log and restart; `return await` in `try` |

## Part 3: TypeScript and tooling (10 minutes)

| Question | A strong answer mentions |
|---|---|
| `unknown`, `any` or `never`? | Narrow before use; `any` disables checks and spreads; `never` for exhaustive checks |
| Can TypeScript validate a request body? | Types are erased; validate with a schema at the boundary; `as` checks nothing; derive types from schemas |
| ES modules or CommonJS? | `"type"`, `.mjs`/`.cjs`; extensions; `import.meta.dirname`; `require(esm)` without top-level `await` |
| What does `npm ci` do differently? | Installs exactly from the lockfile; fails on mismatch; removes `node_modules`; use in CI |

## Part 4: internals, APIs and a scenario (15 minutes)

| Question | A strong answer mentions |
|---|---|
| Is Node single-threaded? | One JavaScript thread; libuv thread pool of 4 for `fs`, `dns.lookup`, some `crypto`, `zlib`; sockets use the OS |
| Workers, cluster or child processes? | CPU-bound JavaScript vs using cores for a server vs other programs; cost of starting; `execFile` not `exec` |
| What is back-pressure? | `write()` returns `false`; wait for `'drain'`; `pipeline` handles it and errors |
| How does your service shut down on deploy? | `SIGTERM`; fail readiness; `server.close()`; finish in-flight; close pools; hard timeout |
| Memory grows until the pod restarts. What do you do? | Watch `heapUsed`; compare two heap snapshots; retainers; unbounded caches, listeners, timers; not just a bigger heap |

## Score each answer

| Score | Meaning |
|---|---|
| 0 | Wrong, or no answer |
| 1 | A correct definition, but no example and no trade-off |
| 2 | Correct, with an example or the mechanism behind it |
| 3 | Correct, with the mechanism, a trade-off or trap, and when you'd use it |

Seventeen questions give a maximum of 51. The total matters less than the pattern: a run of 1s in one part tells
you what to study next. Your self-score isn't an interview result. It's a way to choose what to practise.

## A two-week plan

Each day takes about an hour: read one lesson, run its worked example, and answer its practice question aloud.

| Day | Study | Practise |
|---|---|---|
| 1 | How Node.js interviews work (step 1) | Record three answers using the four moves |
| 2 | JavaScript core (step 2) | Practice exercise: the lost `this` and the loop closure |
| 3 | The event loop (step 3) | Predict the output of three ordering puzzles, then run them |
| 4 | Promises and cancellation (step 4) | Practice exercise: a concurrency limiter with cancellation |
| 5 | TypeScript types (step 5) | Practice exercise: validate unknown input without `as` |
| 6 | Modules and tooling (step 6) | Convert a small CommonJS library to ESM, with `node:test` tests |
| 7 | Rest, or redo the weakest day so far | Mock interview Parts 1 and 2 |
| 8 | Coding rounds (step 7) | Implement `debounce`, then `Promise.all` from scratch |
| 9 | Coding rounds again | Two Coding Interviews exercises, solved in TypeScript |
| 10 | Node internals (step 8) | Practice exercise: process a huge file with streams |
| 11 | Node internals again | Practice exercise: the memory leak |
| 12 | Building APIs (step 9) | Add request IDs and a graceful shutdown test to the API example |
| 13 | Your own project | Explain one real bug or design decision with the four moves |
| 14 | The full mock interview | Compare your scores with day 7, and choose next week's focus |

## Practise it

**Practice:** Run the full mock interview now, before you study, and keep your scores. Run it again on day 14.
Pick the three lowest-scoring questions and write one improved answer for each.

## References
- [Node.js 24 API documentation](https://nodejs.org/docs/latest-v24.x/api/)
- [Node.js learn guides](https://nodejs.org/en/learn/asynchronous-work/event-loop-timers-and-nexttick)
- [TypeScript handbook](https://www.typescriptlang.org/docs/handbook/intro.html)
