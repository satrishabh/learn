**Baseline:** Node.js 24 with npm 11. **Prerequisites:** "Building an HTTP API" and "Promises and async/await".

## What you will learn
You will make installs reproducible with a lockfile, keep dependencies patched, and turn the HTTP server from the
previous lesson into a process that is safe to run in production: validated configuration, structured logs,
health checks, timeouts and graceful shutdown.

## Reproducible installs
`package.json` lists **ranges**: `^4.21.2` accepts any `4.x.y` from 4.21.2 up, and `~4.21.2` accepts only
`4.21.x`. For `0.x` versions, `^0.3.1` accepts only `0.3.x`. The resolved tree, with exact versions and
integrity hashes for every package including indirect ones, lives in `package-lock.json`. Commit the lockfile.

- In CI and Docker builds, run `npm ci`, not `npm install`. It deletes `node_modules`, installs exactly what the
  lockfile says, and fails if `package.json` and the lockfile disagree. `npm install` may update the lockfile.
- Production images need no test tools: `npm ci --omit=dev`.
- `engines` documents the Node version you support. npm only warns on a mismatch unless `engine-strict` is set,
  so check the version in CI too.

```json
{
  "name": "content-service",
  "version": "1.4.0",
  "private": true,
  "type": "module",
  "engines": { "node": ">=24" },
  "scripts": {
    "start": "node server.mjs",
    "dev": "node --watch --env-file-if-exists=.env server.mjs",
    "test": "node --test"
  }
}
```

## Keeping dependencies safe
Every package you add, and everything it depends on, runs with your service's permissions. Before adding one,
check that it is maintained, how many dependencies it pulls in, and whether the standard library already does
the job: `fetch`, `node:test`, `crypto.randomUUID()` and `--env-file` all exist in Node 24.

- `npm audit --omit=dev` reports known vulnerabilities in what you ship. Fail the build on high-severity issues
  with `--audit-level=high`.
- `npm outdated` lists packages with newer versions. Let Dependabot or Renovate open small, regular update pull
  requests, so that each one is easy to test.
- `npm audit signatures` checks registry signatures and provenance attestations of installed packages.
- Install scripts run arbitrary code. Use `npm ci --ignore-scripts` where your dependencies allow it.

## Configuration, logs and health
Follow the twelve-factor rule: configuration comes from **environment variables**, and secrets come from a secret
manager that injects them at run time, never from the repository. Read and validate configuration once at
start-up, and exit with a clear message if a value is wrong. A crash at deploy time is far better than a crash on
the first request. `node --env-file=.env` loads a local file during development.

Write logs as **JSON lines on stdout**, and let the platform collect them. Log events with fields (`status`,
`url`, `userId`), not sentences. pino is a popular, fast logger that does this and adds the time and process ID.

Expose two health endpoints. **Liveness** (`/healthz`) means "the process works; restart me if this fails".
**Readiness** (`/readyz`) means "send me traffic". Fail readiness during shutdown.

## Timeouts and graceful shutdown
Node 24's HTTP server already sets `headersTimeout` (60 s) and `requestTimeout` (300 s). Set them to suit your
service. Set `keepAliveTimeout` longer than your load balancer's idle timeout, or the balancer may reuse a
connection that Node has just closed, and the client gets a 502.

Orchestrators stop a process with `SIGTERM`, then `SIGKILL` after a grace period. On `SIGTERM`:
1. Mark the service not ready.
2. Call `server.close()`. It stops accepting connections and closes idle ones, then waits for active requests.
3. Make kept-alive connections close after their current response, with a `Connection: close` header. Otherwise
   `close()` waits for them until they time out.
4. Exit when `close()` calls back, or force an exit after a timeout shorter than the grace period.

Start the container with `node server.mjs`, not `npm start`, so the signal goes straight to Node. In a container,
Node often runs as PID 1, and Linux applies no default action to signals sent to PID 1. Without a `SIGTERM`
handler, the process ignores the signal and waits for `SIGKILL`.

## Worked example
Save the `package.json` above and this file as `server.mjs`, then run `node server.mjs`. The demo block at the
bottom sends one slow request and then simulates `SIGTERM` with `process.emit`. In production, delete that
block and let the orchestrator, or Ctrl+C, send the signal.

```javascript
import { createServer } from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';

// --- configuration: read once, validate, fail fast ---
const config = {
  port: Number(process.env.PORT ?? 3000),
  shutdownMs: Number(process.env.SHUTDOWN_TIMEOUT_MS ?? 10_000),
};
if (!Number.isInteger(config.port) || config.port < 0 || config.port > 65535) {
  console.error(`invalid PORT: ${process.env.PORT}`);
  process.exit(1);
}

// --- structured logs: one JSON object per line on stdout ---
const log = (level, msg, fields = {}) =>
  console.log(JSON.stringify({ level, msg, service: 'content-service', ...fields }));

let ready = true;

const server = createServer(async (req, res) => {
  if (req.url === '/healthz') return res.end('ok');           // liveness: the process works
  if (req.url === '/readyz') {                                // readiness: send me traffic?
    res.statusCode = ready ? 200 : 503;
    return res.end(ready ? 'ready' : 'shutting down');
  }
  await sleep(300); // stands in for a database call
  res.setHeader('content-type', 'application/json');
  if (!ready) res.setHeader('connection', 'close'); // let the client go, so close() can finish
  res.end(JSON.stringify({ lessons: 42 }));
  log('info', 'request', { method: req.method, url: req.url, status: res.statusCode });
});
server.headersTimeout = 10_000;   // time allowed to send request headers
server.requestTimeout = 30_000;   // time allowed for the whole request
server.keepAliveTimeout = 65_000; // keep longer than the load balancer's idle timeout

server.listen(config.port, () => log('info', 'listening', { port: server.address().port }));

// --- graceful shutdown ---
function shutdown(signal) {
  if (!ready) return;
  ready = false;
  log('info', 'shutting down', { signal });
  server.close(() => {                     // stop accepting; wait for in-flight requests
    log('info', 'stopped');
    process.exitCode = 0;
  });
  setTimeout(() => {                        // never wait for ever
    log('error', 'forced exit after timeout');
    process.exit(1);
  }, config.shutdownMs).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
process.on('unhandledRejection', (err) => {
  log('error', 'unhandled rejection', { err: String(err) });
  process.exit(1);
});

// --- demo only: one request in flight, then a simulated SIGTERM ---
server.once('listening', async () => {
  const base = `http://127.0.0.1:${server.address().port}`;
  const inFlight = fetch(`${base}/lessons`).then((r) => r.json());
  await sleep(100);
  process.emit('SIGTERM', 'SIGTERM'); // in production, the orchestrator sends this
  console.log('in-flight result:', await inFlight);
  const after = await fetch(`${base}/lessons`).then(() => 'served', () => 'refused');
  console.log('new request after shutdown:', after);
});
```

Expected output, with exit code 0:

```text
{"level":"info","msg":"listening","service":"content-service","port":3000}
{"level":"info","msg":"shutting down","service":"content-service","signal":"SIGTERM"}
{"level":"info","msg":"request","service":"content-service","method":"GET","url":"/lessons","status":200}
{"level":"info","msg":"stopped","service":"content-service"}
in-flight result: { lessons: 42 }
new request after shutdown: refused
```

The request that arrived before the signal still got its answer. Then the server closed, and new connections
were refused.

## Practice and self-review
- Delete the `connection: close` line and run again. What is logged now, and what is the exit code? Explain why
  `fetch` keeping its connection alive caused it.
- Run `PORT=abc node server.mjs`. Why is failing here better than failing on the first request?
- Add `pino` with `npm install pino`, replace `log`, and compare its output. Then run `npm ci --omit=dev` in a
  fresh copy of the folder and confirm the server still starts.
- Write a CI job: `npm ci`, `npm test`, and `npm audit --omit=dev --audit-level=high`.

## References
- [npm ci](https://docs.npmjs.com/cli/v11/commands/npm-ci)
- [npm audit](https://docs.npmjs.com/cli/v11/commands/npm-audit)
- [Node.js HTTP server: close, timeouts and keep-alive](https://nodejs.org/docs/latest-v24.x/api/http.html#class-httpserver)
- [Node.js process signal events](https://nodejs.org/docs/latest-v24.x/api/process.html#signal-events)
