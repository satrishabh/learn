**Baseline:** tool-neutral concepts; the worked example runs on Node.js 24. **Prerequisites:** you can run a small
program from a terminal and know what HTTP status codes such as 200, 404 and 500 mean.

## What you will learn
What metrics, logs and traces are, which question each answers, and how a trace ID ties them together. Then three
checklists (RED, USE and the golden signals) that tell you what to measure first.

## Monitoring versus observability
**Monitoring** answers questions you thought of in advance: "is the error rate above 2%?". **Observability** means
you can answer new questions, such as "why are only lesson pages slow?", from the telemetry you already emit,
without shipping new code. OpenTelemetry calls each kind of telemetry a **signal**:

| Signal | What it is | Best for | Cost driver |
|---|---|---|---|
| **Metrics** | Numbers sampled over time, with labels | Dashboards, alerts, trends | Number of label combinations |
| **Logs** | One record per event, with context | The details of one failure | Volume of lines |
| **Traces** | One request's path through many services | Finding *where* time or errors come from | Number of requests kept |

A typical investigation uses all three in order. A metric alert tells you *that* something is wrong. A trace of a
slow or failed request tells you *where*. The logs from that span tell you *why*.

## Logs that machines can read
Write logs as **structured JSON**, one object per line, with the same field names in every service: `time`,
`level`, `service`, `msg` and `trace_id`. A search can then filter on `status=500` instead of matching text.

- **Log events, count everything.** Logging every successful request costs a lot and adds little. Count requests
  in a metric, and log errors, slow requests and important business events.
- **Never log secrets or personal data.** Many people can read the log store.
- **Without a trace ID, logs from different services can't be joined.** The OpenTelemetry lesson shows where it
  comes from.

## What to measure: RED, USE and the golden signals
- **RED**, for every request-driven service such as content-service: **R**ate (requests per second),
  **E**rrors (failed requests per second, or as a share), **D**uration (how long requests take).
- **USE**, for every resource such as a CPU, disk, connection pool or queue: **U**tilisation (how busy),
  **S**aturation (how much work is waiting), **E**rrors.
- The **four golden signals** from Google's SRE book are latency, traffic, errors and saturation: RED plus
  saturation.

Traps people hit:
- **Averages hide pain.** If 95 requests take 40 ms and 5 take 4 s, the average is about 240 ms, and nobody
  experienced that. Use percentiles such as p95 and p99.
- **Separate client errors from server errors.** A 404 for a missing lesson is usually the caller's mistake. A
  500 is yours. Count them apart.
- **Labels multiply.** Every distinct label set is a separate time series. Label by route template
  (`/lessons/{id}`), never by raw path or user ID, or one metric becomes millions of series.

## Worked example
This script plays one minute of traffic to content-service. It logs only the failure, as structured JSON with a
trace ID, counts every request in labelled counters, and then works out RED. Save it as `signals.mjs`:

```javascript
import { randomBytes } from "node:crypto";

// One minute of traffic to content-service: [path, status, duration in ms]
const traffic = [
  ["/lessons/12", 200, 42], ["/lessons/7", 200, 55], ["/lessons/12", 500, 1210],
  ["/lessons/3", 200, 38], ["/lessons/99", 404, 12], ["/lessons/7", 200, 61],
];
const windowSeconds = 60;

const counters = new Map(); // metric: one number per label set
const durations = [];

function log(level, msg, fields) {
  console.log(JSON.stringify({ time: new Date().toISOString(), level,
    service: "content-service", msg, ...fields }));
}

for (const [path, status, ms] of traffic) {
  const traceId = randomBytes(16).toString("hex"); // normally from the traceparent header
  const route = "/lessons/{id}";                      // a template, not the raw path
  const key = `http_requests_total{route="${route}",status="${status}"}`;
  counters.set(key, (counters.get(key) ?? 0) + 1);
  durations.push(ms);
  if (status >= 500) {
    log("error", "lesson lookup failed", { trace_id: traceId, path, status, duration_ms: ms });
  }
}

for (const [key, value] of counters) console.log(key, value);

const total = traffic.length;
const errors = traffic.filter(([, status]) => status >= 500).length;
const sorted = [...durations].sort((a, b) => a - b);
const nearestRank = (q) => sorted[Math.ceil(q * sorted.length) - 1];
console.log(`Rate: ${(total / windowSeconds).toFixed(2)} req/s`);
console.log(`Errors: ${errors}/${total} = ${((errors / total) * 100).toFixed(1)}%`);
console.log(`Duration: p50 ${nearestRank(0.5)} ms, p95 ${nearestRank(0.95)} ms`);
```

Run `node signals.mjs`. Expected output (your `time` and `trace_id` will differ, because they come from the clock
and from random bytes):

```text
{"time":"2026-12-02T20:55:32.753Z","level":"error","service":"content-service","msg":"lesson lookup failed","trace_id":"5757dd2bf7f23fb2879e2f3bee714721","path":"/lessons/12","status":500,"duration_ms":1210}
http_requests_total{route="/lessons/{id}",status="200"} 4
http_requests_total{route="/lessons/{id}",status="500"} 1
http_requests_total{route="/lessons/{id}",status="404"} 1
Rate: 0.10 req/s
Errors: 1/6 = 16.7%
Duration: p50 42 ms, p95 1210 ms
```

Six requests gave one log line and three series. The 404 is not an error. With six samples, p95 is just the
slowest request: percentiles need plenty of traffic to mean much.

## Practice and self-review
- Change `route` to `path` in the counter key. How many series do you get now, and what would happen with a
  million lesson IDs?
- Log requests slower than 1,000 ms at level `warn`. Is a slow success an error under RED?
- For a PostgreSQL connection pool, name one utilisation, one saturation and one error measure.
- A metric alert fires for content-service. In which order would you use metrics, traces and logs, and what does
  each tell you?

## References
- [Observability primer (OpenTelemetry)](https://opentelemetry.io/docs/concepts/observability-primer/)
- [Signals: traces, metrics and logs (OpenTelemetry)](https://opentelemetry.io/docs/concepts/signals/)
- [Monitoring distributed systems (Google SRE book)](https://sre.google/sre-book/monitoring-distributed-systems/)
