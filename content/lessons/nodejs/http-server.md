**Baseline:** Node.js 24. **Prerequisites:** *Promises and async/await*, and HTTP basics: methods, status codes, headers.

## What you will learn
How a Node.js server handles requests, by building a small JSON API with the built-in `node:http` module.

## One handler, every request
`createServer` runs one function for every request. `req` is a readable stream with the method, URL, headers and body; `res` is where you write the status, headers and body. Nothing is routed or parsed for you, and every response must be ended or the client hangs. Collect the body yourself and cap its size, or one client can exhaust your memory.

## Status codes are your contract
Clients act on status codes: `201` created, `400` invalid input, `404` missing, `413` too large, and `500` for bugs, without a stack trace. Catch async errors in one place, because a rejected promise does not reach the server by itself.

## Where frameworks fit
Express, Fastify and NestJS add routing, parsing and middleware on this same model. For production, add timeouts and graceful shutdown (see *npm and production readiness*).

## Worked example
Save as `server.mjs` and run `node server.mjs`. It needs no packages.

```javascript
import { createServer } from 'node:http';

const notes = new Map();
let nextId = 1;

const httpError = (status, message) => Object.assign(new Error(message), { status });

function send(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
}

async function readJson(req) {
  let raw = '';
  req.setEncoding('utf8');
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 10_000) throw httpError(413, 'body too large');
  }
  try {
    return JSON.parse(raw);
  } catch {
    throw httpError(400, 'invalid JSON');
  }
}

async function handle(req, res) {
  const { pathname } = new URL(req.url, 'http://localhost');
  if (req.method === 'POST' && pathname === '/notes') {
    const body = await readJson(req);
    if (typeof body?.text !== 'string') throw httpError(400, 'text is required');
    const note = { id: nextId++, text: body.text };
    notes.set(note.id, note);
    return send(res, 201, note);
  }
  const id = Number(pathname.match(/^\/notes\/(\d+)$/)?.[1]);
  if (req.method === 'GET' && notes.has(id)) return send(res, 200, notes.get(id));
  throw httpError(404, 'not found');
}

createServer((req, res) => {
  handle(req, res).catch((err) => {
    if (!err.status) console.error(err);
    send(res, err.status ?? 500, { error: err.status ? err.message : 'internal error' });
  });
}).listen(3000);
```

In a second terminal:

```bash
curl -w '\n' -X POST localhost:3000/notes -d '{"text":"learn node:http"}'
curl -w '\n' localhost:3000/notes/1
curl -w '\n' localhost:3000/notes/7
curl -w '\n' -X POST localhost:3000/notes -d '{}'
```

Expected output:

```text
{"id":1,"text":"learn node:http"}
{"id":1,"text":"learn node:http"}
{"error":"not found"}
{"error":"text is required"}
```

Add `-i` to see status lines such as `HTTP/1.1 201 Created`.

## Practice and self-review
1. Send a body over 10,000 characters. Which status comes back?
2. Add `DELETE /notes/:id` returning `204` or `404`.
3. Throw an error inside `handle`. Confirm the client sees only `internal error`.

## References
- [Node.js HTTP module](https://nodejs.org/docs/latest/api/http.html)
