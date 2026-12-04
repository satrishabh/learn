**Baseline:** Architecture concepts; the example runs on Node.js 24.
**Prerequisites:** *Data ownership, sagas and the outbox*.

## What you will learn
You will protect a service from slow and failing dependencies with timeouts, retries, circuit breakers,
bulkheads and fallbacks, and learn how these tools combine without making an outage worse.

## Timeouts come first
Assume every network call can fail **or hang**. A hang is worse: each waiting request holds a thread, a
connection or memory, and a slow dependency soon exhausts the caller. So:
- give every call a timeout, and set connect and read timeouts separately where the client allows it;
- base the timeout on the dependency's measured latency (for example a little above its p99), not a round guess;
- keep an overall **deadline** for the incoming request. A call made with 50 ms of budget left should use 50 ms,
  not its usual 2 s. gRPC passes deadlines along a chain of calls.

## Retries, without a retry storm
Retry only **transient** failures (timeouts, 503, connection resets), and only **idempotent** operations. For a
`POST` that charges money, send an idempotency key, so the server can recognise the repeat.

- **Exponential backoff** doubles the wait each time: 100 ms, 200 ms, 400 ms, up to a cap.
- **Jitter** randomises each wait. Without it, a thousand clients that failed together retry together, and knock
  the recovering service over again. "Full jitter" waits a random time between zero and the cap.
- **Limit the total.** Three attempts per call is plenty. Retry at one layer only: if three layers each retry
  three times, one user request can become 27 calls to the bottom service.

## Circuit breakers, bulkheads and fallbacks
A **circuit breaker** watches the failures of calls to one dependency:

| State | Behaviour |
|---|---|
| Closed | Calls pass through, and failures are counted |
| Open | After too many failures, calls fail at once, without touching the dependency |
| Half-open | After a pause, one trial call is allowed. Success closes the circuit; failure opens it again |

Failing fast saves the caller's threads and gives the dependency room to recover.

A **bulkhead** gives each dependency its own limited pool, such as a few connections or a concurrency limit, so
one slow dependency can't use up every thread. A **fallback** is the answer when a call fails: a cached value,
a default, or a partial page ("progress unavailable"). A fallback must be cheap and must not itself depend on
the failing service.

**Rate limiting and load shedding** protect a service from its callers. Answer `429` or `503` early, rather
than accepting work you can't finish.

## Where to implement them
Libraries: Resilience4j or Spring Framework 7's `@Retryable` in Java (see *Caching, async messaging and
resilience*), cockatiel or opossum in Node.js, failsafe-go in Go. A **service mesh** such as Istio or Linkerd
can add timeouts and retries to every call without code changes. If you use one, don't also retry in code.

Test it all: inject latency and failures in staging, kill pods during load tests, and check that the dashboards
and alerts show what happened.

## Worked example
A small retry helper and circuit breaker, written out so that every state change is visible. A fake clock
keeps the circuit-breaker part fast. Save as `resilience.mjs`:

```javascript
import { setTimeout as sleep } from 'node:timers/promises';

// Retry with exponential backoff and "full jitter": wait a random time up to the cap.
async function withRetry(fn, { attempts = 3, baseMs = 100, maxMs = 2000 } = {}) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn();
    } catch (e) {
      if (attempt === attempts) throw e;
      const capMs = Math.min(maxMs, baseMs * 2 ** (attempt - 1));
      console.log(`  attempt ${attempt} failed (${e.message}); retrying within ${capMs} ms`);
      await sleep(Math.random() * capMs);
    }
  }
}

// A circuit breaker: CLOSED -> OPEN after N failures in a row -> HALF_OPEN after a pause -> one trial call.
class CircuitBreaker {
  state = 'CLOSED';
  failures = 0;
  openedAt = 0;

  constructor({ failureThreshold, openMs, now }) {
    Object.assign(this, { failureThreshold, openMs, now });
  }

  async call(fn, fallback) {
    if (this.state === 'OPEN') {
      if (this.now() - this.openedAt < this.openMs) return fallback('circuit open');
      this.state = 'HALF_OPEN'; // let one trial call through
    }
    try {
      const result = await fn();
      this.state = 'CLOSED';
      this.failures = 0;
      return result;
    } catch (e) {
      this.failures++;
      if (this.state === 'HALF_OPEN' || this.failures >= this.failureThreshold) {
        this.state = 'OPEN';
        this.openedAt = this.now();
      }
      return fallback(e.message);
    }
  }
}

// 1. A transient fault: the retry hides it.
let flaky = 0;
const transient = async () => {
  if (++flaky < 3) throw new Error('503');
  return '12 lessons completed';
};
console.log('retry:', await withRetry(transient));

// 2. A real outage: the breaker stops the calls. A fake clock keeps the demo fast.
let clock = 0;
let calls = 0;
let healthy = false;
const progressService = async () => {
  calls++;
  if (!healthy) throw new Error('503');
  return '12 lessons completed';
};
const breaker = new CircuitBreaker({ failureThreshold: 3, openMs: 10_000, now: () => clock });

for (const seconds of [0, 1, 2, 3, 4, 12, 13]) {
  clock = seconds * 1000;
  healthy = seconds >= 11; // progress-service recovers at 11 s
  const result = await breaker.call(progressService, (why) => `fallback (${why})`);
  console.log(`t=${String(seconds).padStart(2)}s ${breaker.state.padEnd(6)} calls=${calls} ${result}`);
}
```

Run `node resilience.mjs`. Expected output:

```text
  attempt 1 failed (503); retrying within 100 ms
  attempt 2 failed (503); retrying within 200 ms
retry: 12 lessons completed
t= 0s CLOSED calls=1 fallback (503)
t= 1s CLOSED calls=2 fallback (503)
t= 2s OPEN   calls=3 fallback (503)
t= 3s OPEN   calls=3 fallback (circuit open)
t= 4s OPEN   calls=3 fallback (circuit open)
t=12s CLOSED calls=4 12 lessons completed
t=13s CLOSED calls=5 12 lessons completed
```

While the circuit was open, `calls` stayed at 3: the struggling service got no traffic from this caller. At
12 s the trial call succeeded and the circuit closed. This breaker counts failures in a row and allows one
trial call. Resilience4j uses a sliding window and a failure *rate* instead: by default it opens when at least
half of the last 100 calls failed (and only once 100 calls have been recorded), stays open for 60 s, then lets
10 trial calls through in half-open. It has the same three states, plus `DISABLED`, `FORCED_OPEN` and `METRICS_ONLY` for operators.

## Practice and self-review
- Make the service recover at 13 s instead of 11 s. Trace the states from 12 s onwards.
- Wrap `progressService` in `withRetry` inside the breaker. How many calls reach the service before the circuit
  opens? Is that what you want?
- Add a timeout to `withRetry` with `AbortSignal.timeout`, and make the fake service hang. What does the caller see?
- Your API calls three dependencies per request, each through a 20-thread pool. Explain why one slow
  dependency can't block the other two.

## References
- [AWS Builders' Library: timeouts, retries and backoff with jitter](https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/)
- [Martin Fowler: CircuitBreaker](https://martinfowler.com/bliki/CircuitBreaker.html)
- [Resilience4j: CircuitBreaker](https://resilience4j.readme.io/docs/circuitbreaker)
- [gRPC: deadlines](https://grpc.io/docs/guides/deadlines/)
