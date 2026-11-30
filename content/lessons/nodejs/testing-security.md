## Testing in Node

Node 20+ ships a built-in test runner:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';

test('adds numbers', () => {
  assert.equal(1 + 1, 2);
});
```

Run with `node --test`. Vitest and Jest are popular alternatives.

## Security checklist

**Security checklist (OWASP)**

- Validate input with zod or class-validator
- Use parameterized queries; never concatenate SQL
- Set security headers with helmet, and rate-limit auth endpoints
- Hash passwords with bcrypt or argon2
- Keep dependencies patched (`npm audit`, Dependabot or Renovate)
- Never `eval` user input