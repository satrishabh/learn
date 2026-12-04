**Baseline:** Node.js 24, Express 5, Fastify 5 and NestJS 12. **Prerequisites:** promises (step 4); HTTP basics.

Backend rounds ask how you would build and run an API: how a request flows through the framework, where input is
validated, how errors become responses, and how the service stops without dropping requests. The answers are
much the same whichever framework you use, so explain the model and then map it to the one you know.

## The middleware model

A request passes through an ordered chain of functions. Each can read or change the request, end the response,
or pass control on.

- **Express:** `(req, res, next) => {}`. Middleware runs in the order you register it. An **error handler** has
  four parameters, `(err, req, res, next)`, and is registered last. Since **Express 5**, a handler that returns a
  rejected promise passes the error to `next` automatically. In Express 4, an error thrown inside an `async`
  handler is not caught; you had to call `next(err)` yourself or use a wrapper.
- **Koa-style "onion":** `async (ctx, next) => { before; await next(); after; }`. Code after `await next()` runs on
  the way back out, which makes timing, logging and error handling simple. The worked example uses this model.
- **Fastify:** **hooks** (`onRequest`, `preHandler`, `onSend` and others) and **plugins** with encapsulation: a
  plugin's decorators and hooks apply only inside its own scope. Routes declare a **JSON Schema** for the body,
  query and response; Fastify validates the input and uses the response schema to serialise faster and to drop
  fields that aren't declared.
- **NestJS:** modules, controllers and providers wired by **dependency injection**. A request goes through
  middleware, then **guards** (may this caller do this?), then **interceptors** (before), then **pipes**
  (validate and transform, such as `ValidationPipe` with `class-validator`), then the handler, then interceptors
  (after). **Exception filters** turn thrown errors into responses.

**Trap:** order matters. A logger registered after the error handler never sees failed requests, and an auth
check registered after a route doesn't protect it.

## Validate at the boundary

TypeScript types are erased (step 5), so every request body, query string, header and message is untrusted.

- Validate with a schema (JSON Schema in Fastify, Zod, or `class-validator` DTOs in NestJS), and derive the
  TypeScript type from the schema so the two can't drift apart.
- Reject or strip unknown fields. Copying a whole body into a database update is how users make themselves admin
  (**mass assignment**).
- Limit the body size, and check types and ranges, not just presence.
- Answer `400` for a malformed request and `422` (or `400`) when the request is well formed but fails validation.
  Pick one convention and document it.

## Error handling

- Separate **operational errors** (bad input, a timeout from a dependency, a missing record) from **programmer
  errors** (a `TypeError` from a bug). Map operational errors to `4xx` or a `503`, with a clear message.
- Have **one** central error handler. It logs the full error with a request ID, and returns a generic `500` body
  for anything unexpected. Never send stack traces or internal messages to the client.
- After an `uncaughtException`, the process is in an unknown state. Log, stop accepting work, and exit; let the
  process manager or orchestrator restart it.
- Set timeouts on every outgoing call, for example with `AbortSignal.timeout`, so one slow dependency can't tie up
  every request.

## Graceful shutdown

When a platform such as Kubernetes stops a container, it sends `SIGTERM`, waits for a grace period, then sends
`SIGKILL`. A good shutdown handler:

1. Fails the **readiness** check, so the load balancer stops sending new traffic.
2. Calls `server.close()`, which stops accepting connections. Since Node 19 it also closes idle keep-alive
   connections. Its callback runs when the in-flight requests have finished.
3. Closes database pools and message consumers, and flushes logs.
4. Exits, and has a hard timeout (shorter than the grace period) that forces an exit if something hangs.

**Trap:** start the container with `node server.js` directly, not through a shell wrapper, so the signal reaches
Node.

## Security basics to mention

- Parameterised queries or a query builder, never string concatenation (SQL injection).
- Security headers (for example with `helmet`), an explicit CORS allow-list, and rate limiting on login and other
  expensive routes.
- **Prototype pollution:** merging untrusted JSON into an object can set `__proto__`. Validate first, and use
  `Map` or `Object.create(null)` for dictionaries keyed by user input.
- **ReDoS:** don't run complex regular expressions on unbounded user input.
- Secrets from the environment or a secret manager, not the repository. Run as a non-root user.
- Review dependencies and run `npm audit` (step 6).

## Worked example

Save as `api.js`. It uses only `node:http`, with a ten-line `compose` function in the Koa style, so you can see
the mechanism that frameworks hide. It starts the server, sends five requests with `fetch`, then shuts down.

```js
const http = require('node:http');

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Middleware: (ctx, next) => Promise. Each one can act before and after the rest of the chain.
function compose(middleware) {
  return (ctx) => {
    const dispatch = (i) => (i < middleware.length ? middleware[i](ctx, () => dispatch(i + 1)) : Promise.resolve());
    return dispatch(0);
  };
}

const log = [];
const users = new Map([[1, { id: 1, name: 'Asha' }]]);

async function errorHandler(ctx, next) {
  try {
    await next();
  } catch (err) {
    const status = err instanceof HttpError ? err.status : 500;
    ctx.status = status;
    ctx.body = { error: status === 500 ? 'Internal Server Error' : err.message }; // never leak internals
    if (status === 500) ctx.logDetail = err.message;                              // keep the detail in the server log
  }
}

async function requestLog(ctx, next) {
  await next();
  const detail = ctx.logDetail ? ` (${ctx.logDetail})` : '';
  log.push(`${ctx.req.method} ${ctx.req.url} ${ctx.status}${detail}`); // runs last: sees the final status
}

async function readJson(ctx, next) {
  if (ctx.req.method === 'POST') {
    let raw = '';
    for await (const chunk of ctx.req) {
      raw += chunk;
      if (raw.length > 1_000) throw new HttpError(413, 'body too large');
    }
    try {
      ctx.json = JSON.parse(raw);
    } catch {
      throw new HttpError(400, 'body must be JSON');
    }
  }
  await next();
}

async function routes(ctx) {
  const { method, url } = ctx.req;
  if (method === 'POST' && url === '/users') {
    const name = ctx.json?.name;
    if (typeof name !== 'string' || name.trim().length < 2) {
      throw new HttpError(422, 'name must be a string of at least 2 characters');
    }
    const user = { id: users.size + 1, name: name.trim() };
    users.set(user.id, user);
    ctx.status = 201;
    ctx.body = user;
  } else if (method === 'GET' && url === '/boom') {
    throw new Error('db connect ECONNREFUSED 10.0.0.5:5432'); // internal detail: must not reach the client
  } else {
    throw new HttpError(404, 'not found');
  }
}

// Order matters: requestLog is outermost, so it also sees the status the error handler sets.
const app = compose([requestLog, errorHandler, readJson, routes]);

const server = http.createServer(async (req, res) => {
  const ctx = { req, status: 200, body: null };
  await app(ctx);
  res.writeHead(ctx.status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(ctx.body));
});

function shutdown() {
  // Stop accepting connections; the callback runs after in-flight requests finish.
  server.close(() => {
    console.log('closed cleanly');
    console.log(log);
  });
  setTimeout(() => process.exit(1), 10_000).unref(); // hard limit if something hangs
}
process.once('SIGTERM', shutdown);

server.listen(0, async () => {
  const base = `http://localhost:${server.address().port}`;
  const post = (body) => fetch(`${base}/users`, { method: 'POST', body, headers: { 'content-type': 'application/json' } });
  for (const res of [
    await post(JSON.stringify({ name: 'Ravi' })),
    await post(JSON.stringify({ name: 'R' })),
    await post('{not json'),
    await fetch(`${base}/boom`),
    await fetch(`${base}/nowhere`),
  ]) {
    console.log(res.status, await res.text());
  }
  shutdown(); // in production, the platform sends SIGTERM instead
});
```

Run `node api.js`. Expected output:

```text
201 {"id":2,"name":"Ravi"}
422 {"error":"name must be a string of at least 2 characters"}
400 {"error":"body must be JSON"}
500 {"error":"Internal Server Error"}
404 {"error":"not found"}
closed cleanly
[
  'POST /users 201',
  'POST /users 422',
  'POST /users 400',
  'GET /boom 500 (db connect ECONNREFUSED 10.0.0.5:5432)',
  'GET /nowhere 404'
]
```

The client gets a generic `500`, but the log line keeps the real cause. `requestLog` is first in the chain, so it
runs last on the way out and sees every final status, including the ones the error handler set. Swap the first
two entries in `compose` and run it again: only the successful request is logged, because the errors skip the
rest of `requestLog`.

## Interview questions

These answers were run on Node.js 24.22.3 with `node:http` and plain JavaScript.

**Q: How does a JSON body cause prototype pollution?**
`JSON.parse('{"__proto__": {"isAdmin": true}}')` creates an ordinary own property called `__proto__`, which is
harmless on its own. A naive recursive merge then does `target["__proto__"]`, which is `Object.prototype`, and
copies `isAdmin` onto it: afterwards `({}).isAdmin` was `true` for **every** object in the process. Merging into
`Object.create(null)` left it `undefined`. Validate the shape first, skip `__proto__`, `constructor` and
`prototype` keys in merges, and use `Map` for user-keyed data.

**Q: What does "Cannot set headers after they are sent to the client" mean?**
The response has already started (here, `res.end('first')`), and something then tried to change it:
`ERR_HTTP_HEADERS_SENT`. In Express it usually means a handler sent a response and then called `next()`, or sent
twice, for example a missing `return` after `res.status(400).json(...)`. Return right after sending.

**Q: What timeouts does Node's HTTP server have by default?**
On Node 24, `requestTimeout` is 300,000 ms (the whole request must arrive within 5 minutes), `headersTimeout` is
60,000 ms, and `keepAliveTimeout` is 5,000 ms. Behind a load balancer, set `keepAliveTimeout` **longer** than the
balancer's idle timeout, or the balancer can reuse a connection Node has just closed and the client sees a 502.

**Q: How do you put a deadline on an outgoing `fetch`?**
Pass `signal: AbortSignal.timeout(ms)`. Against a server that never answered, the call rejected after 200 ms with
`TimeoutError: The operation was aborted due to timeout`. Check `err.name === 'TimeoutError'` to tell a timeout
from a client disconnect (`AbortError`), and combine both with `AbortSignal.any`.

**Q: `?tag=a&tag=b&limit=10`: what does `searchParams.get('tag')` return, and what type is `limit`?**
`get` returns the **first** value, `'a'`; `getAll('tag')` returns `['a', 'b']`; and `Object.fromEntries` keeps the
**last**, `'b'`. Every value is a string (`'10'`), and a missing key is `null`. A `+` decodes to a space. Parse and
validate query parameters like any other input.

**Q: Should an API handler catch every error itself?**
No. Catch only what you can handle (a missing record becomes a 404, a validation error a 400), and let everything
else reach the central error handler, which logs it with the request ID and returns a generic 500. Catching
everywhere duplicates logging and tends to turn bugs into misleading 4xx responses. The worked example shows the
central handler.

## Practise it

**Practice:** Add two things to the example. First, a request-ID middleware that reads `x-request-id` or creates
one with `crypto.randomUUID()`, returns it in a response header, and adds it to every log line. Second, a slow
route that waits two seconds, and a test that starts a request, calls `shutdown()` straight away, and shows that
the request still completes before the server closes.

## References
- [Express error handling](https://expressjs.com/en/guide/error-handling.html)
- [Fastify validation and serialization](https://fastify.dev/docs/latest/Reference/Validation-and-Serialization/)
- [NestJS request lifecycle](https://docs.nestjs.com/faq/request-lifecycle)
- [Node.js `http.Server` and `server.close()`](https://nodejs.org/docs/latest-v24.x/api/http.html)
- [Node.js security best practices](https://nodejs.org/en/learn/getting-started/security-best-practices)
- [OWASP Node.js security cheat sheet](https://cheatsheetseries.owasp.org/cheatsheets/Nodejs_Security_Cheat_Sheet.html)
