**Baseline:** Node.js 24.7 or later (for `crypto.argon2`), no npm packages. **Prerequisites:** "Building an HTTP
API" and "npm and production readiness".

## What you will learn
You will test Node code with the built-in test runner, including fake timers, and close the security holes that
Node services open most often: unchecked input, path traversal, prototype pollution, weak password storage and
unlimited login attempts.

## The built-in test runner
`node --test` finds test files such as `*.test.mjs` and files under a `test/` folder, runs each file in its own
process, and prints a report. You need no framework.

- `describe` groups tests, and `it` (or `test`) defines one. An `async` test fails if its promise rejects.
- Use `node:assert/strict`. `deepEqual` compares structure, `throws` and `rejects` check errors, and
  `match` checks a string against a regular expression.
- Each test receives a context `t`. **`t.mock.fn()`** creates a spy that records its calls. **`t.mock.timers`**
  fakes `setTimeout`, `setInterval` and `Date`, so a one-minute window takes no real time. Mocks created through
  `t` are reset when the test ends.
- To test an HTTP API, start the real server with `listen(0)` in a `before` hook, so the OS picks a free port.
  Call it with `fetch`, and close it in `after`.
- `--watch` reruns tests on change. `--experimental-test-coverage` adds a coverage report. Coverage is still
  experimental in Node 24.

Vitest and Jest remain good choices, especially for TypeScript-heavy or front-end code. The habits are the same:
test the rejection paths as carefully as the happy path.

## Validate input at the boundary
Everything from outside, including the body, query string, headers and file names, is untrusted. Validate it
where it enters, against an **allowlist** of what is valid, and **copy only the fields you expect** into a new
object. A schema library such as zod does this declaratively.

**Prototype pollution.** `JSON.parse` keeps a `"__proto__"` key as an ordinary property. A naive recursive merge
of that object into another one then writes into `Object.prototype`, and every object in the process gains the
attacker's property, for example `isAdmin`. Copying known fields defeats this. So do `Object.create(null)` for
lookup maps and a `Map` for user-keyed data.

**SQL injection.** Always pass values as query parameters (`$1` or `?`), never by building SQL strings.

## Files, passwords and abuse
**Path traversal.** A file name like `../.env` escapes your folder. Resolve the full path, then check that it
starts with the allowed folder **plus a path separator**. Without the separator, `/srv/lessons-private` would pass
a check for `/srv/lessons`.

**Passwords.** Never store them in plain text or with a fast hash such as SHA-256. Use a slow, salted,
memory-hard function. Node 24.7 added `crypto.argon2()`, and **argon2id** with 19 MiB of memory and 2 passes is
OWASP's minimum recommended setting. `crypto.scrypt()` is the long-standing built-in alternative. Compare hashes
with `crypto.timingSafeEqual`, so the response time doesn't reveal how many bytes matched.

**Abuse.** Rate-limit logins and other expensive endpoints per user and per IP address. Keep the counters in a
shared store such as Redis when you run several instances.

**Also:**
- Set security headers, for example with helmet: `Content-Security-Policy`, `Strict-Transport-Security`,
  `X-Content-Type-Options`.
- Return generic error messages, and keep the details in logs.
- Never pass user input to `eval`, `new Function` or `child_process.exec`.
- Keep dependencies patched (see the previous lesson).
- `node --permission --allow-fs-read=./lessons app.mjs` limits what the process may touch. The permission model
  is stable since Node 23.5. It is a seat belt for your own code, not a sandbox for malicious code.

## Worked example
Save as `progress.test.mjs` and run `node --test`. The code under test is at the top of the file so you can paste
one file.

```javascript
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { argon2, randomBytes, timingSafeEqual } from 'node:crypto';
import { resolve, sep } from 'node:path';
import { promisify } from 'node:util';

// ---- code under test (in a real project, import it from ./security.mjs) ----

const argon2id = promisify(argon2);
const COST = { parallelism: 1, tagLength: 32, memory: 19_456, passes: 2 }; // 19 MiB, 2 passes

async function hashPassword(password) {
  const nonce = randomBytes(16); // a new random salt for every password
  const hash = await argon2id('argon2id', { ...COST, message: password, nonce });
  return `${nonce.toString('base64')}:${hash.toString('base64')}`;
}

async function verifyPassword(password, stored) {
  const [nonce, expected] = stored.split(':').map((part) => Buffer.from(part, 'base64'));
  const actual = await argon2id('argon2id', { ...COST, message: password, nonce });
  return timingSafeEqual(actual, expected); // constant-time comparison
}

const LESSONS_DIR = resolve('lessons');

function lessonPath(name) {
  const full = resolve(LESSONS_DIR, name);
  if (!full.startsWith(LESSONS_DIR + sep)) throw new Error('path escapes the lessons folder');
  return full;
}

function parseProgress(json) {
  const body = JSON.parse(json);
  if (typeof body?.lessonId !== 'string' || !/^[a-z0-9-]{1,80}$/.test(body.lessonId)) {
    throw new TypeError('invalid lessonId');
  }
  if (!Number.isInteger(body.score) || body.score < 0 || body.score > 100) {
    throw new TypeError('invalid score');
  }
  return { lessonId: body.lessonId, score: body.score }; // copy known fields only
}

function rateLimiter({ limit, windowMs }) {
  const windows = new Map();
  return (key) => {
    const now = Date.now();
    const w = windows.get(key);
    if (!w || now - w.start >= windowMs) {
      windows.set(key, { start: now, count: 1 });
      return true;
    }
    w.count++;
    return w.count <= limit;
  };
}

// ---- tests ----

describe('passwords', () => {
  it('salts every hash and verifies only the right password', async () => {
    const a = await hashPassword('correct horse');
    const b = await hashPassword('correct horse');
    assert.notEqual(a, b);
    assert.equal(await verifyPassword('correct horse', a), true);
    assert.equal(await verifyPassword('wrong horse', a), false);
  });
});

describe('lessonPath', () => {
  it('allows a file inside the folder', () => {
    assert.equal(lessonPath('java/setup.md'), resolve('lessons', 'java', 'setup.md'));
  });
  it('rejects ../ traversal', () => {
    assert.throws(() => lessonPath('../.env'), /escapes/);
  });
});

describe('parseProgress', () => {
  it('rejects a score that is not an integer from 0 to 100', () => {
    assert.throws(() => parseProgress('{"lessonId":"event-loop","score":"100"}'), TypeError);
  });
  it('drops unknown fields, including __proto__', () => {
    const json = '{"lessonId":"event-loop","score":90,"isAdmin":true,"__proto__":{"isAdmin":true}}';
    const progress = parseProgress(json);
    assert.deepEqual(progress, { lessonId: 'event-loop', score: 90 });
    assert.equal(progress.isAdmin, undefined);
  });
});

describe('rateLimiter', () => {
  it('allows 3 attempts a minute per key', (t) => {
    t.mock.timers.enable({ apis: ['Date'] }); // fake clock, reset after this test
    const allow = rateLimiter({ limit: 3, windowMs: 60_000 });
    assert.deepEqual([1, 2, 3, 4].map(() => allow('asha')), [true, true, true, false]);
    assert.equal(allow('ravi'), true);
    t.mock.timers.tick(60_000);
    assert.equal(allow('asha'), true);
  });
});
```

Expected output (durations vary; the password test is slow on purpose):

```text
▶ passwords
  ✔ salts every hash and verifies only the right password (171.9881ms)
✔ passwords (173.4454ms)
▶ lessonPath
  ✔ allows a file inside the folder (0.2205ms)
  ✔ rejects ../ traversal (0.4645ms)
✔ lessonPath (0.9016ms)
▶ parseProgress
  ✔ rejects a score that is not an integer from 0 to 100 (0.3389ms)
  ✔ drops unknown fields, including __proto__ (1.0137ms)
✔ parseProgress (1.5633ms)
▶ rateLimiter
  ✔ allows 3 attempts a minute per key (0.9208ms)
✔ rateLimiter (1.2506ms)
ℹ tests 6
ℹ suites 4
ℹ pass 6
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 290.7437
```

The rate-limit test covers a full minute in about a millisecond, because `t.mock.timers` moves the fake clock
forward instead of waiting.

## Practice and self-review
- Change the check in `lessonPath` to `full.startsWith(LESSONS_DIR)`. Write a test with a name that now escapes
  the folder.
- Replace the `return` in `parseProgress` with `return Object.assign({}, body)`. Which test fails, and what does
  the copied object's prototype become?
- Add a test that uses `t.mock.fn()` as an `audit` callback and checks it is called once for each rejected login.
- Start the server from "Building an HTTP API" in a `before` hook with `listen(0)`, and test that
  `POST /notes` with `{}` returns `400`.
- Run `node --test --experimental-test-coverage`. Which lines are not covered?

## References
- [Node.js test runner](https://nodejs.org/docs/latest-v24.x/api/test.html)
- [crypto.argon2](https://nodejs.org/docs/latest-v24.x/api/crypto.html#cryptoargon2algorithm-parameters-callback)
- [OWASP password storage cheat sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
- [Node.js security best practices](https://nodejs.org/en/learn/getting-started/security-best-practices)
