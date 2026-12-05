**Baseline:** Node.js 24 and npm 11. **Prerequisites:** JavaScript core (step 2).

Tooling questions sound dull, but they reveal real experience. Anyone who has shipped a library or fixed a broken
build can explain why `require` is "not defined", what a lockfile is for, and why `^1.2.3` upgraded something
overnight.

## CommonJS and ES modules

| | CommonJS (CJS) | ES modules (ESM) |
|---|---|---|
| Syntax | `require()`, `module.exports` | `import`, `export` |
| Loading | Synchronous, when `require` runs | Parsed and linked before any code runs, then evaluated |
| Exports | The `module.exports` object; destructured values are copies | **Live bindings**: importers see later changes |
| Top-level `await` | No | Yes |
| Relative paths | Extension optional: `require('./util')` | Extension required: `import './util.js'` |
| File and folder | `__filename`, `__dirname` | `import.meta.filename`, `import.meta.dirname` |
| Top-level `this` | `module.exports` | `undefined` |
| Strict mode | Only with `'use strict'` | Always |

**How Node decides which one a file is:** `.mjs` is always ESM and `.cjs` is always CommonJS. A `.js` file follows
the `"type"` field of the nearest `package.json`: `"module"` means ESM, and `"commonjs"` or no field means
CommonJS. If there is no `"type"` and the file uses `import` or `export`, Node 24 detects that and runs it as ESM,
with a warning about the extra parsing when a `package.json` without `"type"` exists. Set `"type"` explicitly.

## Mixing the two

- **ESM importing CJS** works. `module.exports` becomes the default export, and Node detects named exports by
  static analysis where it can.
- **CJS requiring ESM** works in Node 24 (and since Node 22.12), as long as the ES module graph has no top-level
  `await`. If it has, `require` throws `ERR_REQUIRE_ASYNC_MODULE`, and you use `await import()` instead.
- **`import()`** (dynamic import) works in both systems and returns a promise.
- `createRequire(import.meta.url)` gives an ES module a `require` function, for example to load a JSON file the
  CommonJS way.

## `package.json` fields that matter

- **`"exports"`** defines the package's public entry points. Anything not listed can't be imported, which stops
  users from depending on internal files. **Conditional exports** pick a file by how it is loaded: `"import"`,
  `"require"`, `"types"` (for TypeScript) and `"default"`. When `"exports"` exists, it takes priority over
  `"main"`.
- **`"imports"`** defines private aliases inside a package, which must start with `#`, such as `#db`.
- **The dual-package hazard:** if a package ships both a CommonJS and an ESM build, an application can load
  **both**, and then there are two copies of its state and two different classes, so `instanceof` fails. Ship
  one format, or keep the state in one of them.
- **`"engines"`** documents the Node versions you support.

## npm, semver and lockfiles

- **Semantic versioning:** `MAJOR.MINOR.PATCH`. A major release may break the API; minor adds features; patch
  fixes bugs.
- `^1.2.3` means `>=1.2.3 <2.0.0`. `~1.2.3` means `>=1.2.3 <1.3.0`. For versions below 1.0, the caret is
  stricter: `^0.2.3` means `>=0.2.3 <0.3.0`.
- **`package-lock.json`** records the exact version and integrity hash of every package in the tree. Commit it.
  `npm install` can update it; **`npm ci`** installs exactly what it says, removes any existing `node_modules`
  first, and fails if the lockfile doesn't match `package.json`. Use `npm ci` in CI and Docker builds.
- `dependencies` are needed at run time. `devDependencies` are for building and testing. `peerDependencies` say
  "I need this, but the application provides it", as a plugin does with its host framework.
- **Supply chain:** install scripts such as `postinstall` run code on your machine. Review new dependencies,
  run `npm audit`, keep the lockfile under review, and consider `--ignore-scripts` in CI.

## Testing with `node:test`

Node has a built-in test runner, so a small service needs no test framework.

- `node --test` finds and runs test files, such as files ending in `.test.js`, each in its own process.
- Import `test`, or `describe` and `it`, from `node:test`, and assertions from `node:assert/strict`.
- `mock.fn()` records calls, `mock.method(object, 'name')` replaces a method, and `mock.timers` fakes
  `setTimeout` and `Date` so a test doesn't have to wait.
- `node --test --watch` reruns tests when files change.

Interviewers also ask what to test: pure logic with unit tests, HTTP handlers through the real router (for
example by injecting requests), and the database with a real instance in a container rather than a mock.

## Worked example

Save as `modules.mjs`. It builds a small package with an `"exports"` map in a temporary folder, loads it both
ways, then deletes it.

```js
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// In an ES module there is no require, module or __dirname, and top-level `this` is undefined.
console.log(typeof require, typeof __dirname, this, import.meta.filename.endsWith('modules.mjs'));

// Build a tiny package with an "exports" map and both builds, in a temporary folder.
const root = mkdtempSync(join(tmpdir(), 'exports-demo-'));
const pkg = join(root, 'node_modules', 'dual-lib');
mkdirSync(pkg, { recursive: true });
writeFileSync(join(pkg, 'package.json'), JSON.stringify({
  name: 'dual-lib',
  version: '1.0.0',
  exports: {
    '.': { import: './index.mjs', require: './index.cjs' },
    './package.json': './package.json',
  },
}));
writeFileSync(join(pkg, 'index.mjs'), "export const format = 'esm';\n");
writeFileSync(join(pkg, 'index.cjs'), "exports.format = 'cjs';\n");
writeFileSync(join(pkg, 'internal.js'), "exports.secret = 'not exported';\n");
writeFileSync(join(root, 'app.mjs'), "export { format } from 'dual-lib';\n");

try {
  const requireFromRoot = createRequire(join(root, 'app.cjs'));
  console.log('require picks', requireFromRoot('dual-lib').format);

  const app = await import(pathToFileURL(join(root, 'app.mjs')).href); // top-level await works in ESM
  console.log('import picks', app.format);

  try {
    requireFromRoot('dual-lib/internal.js');
  } catch (err) {
    console.log('deep import blocked:', err.code);
  }
  console.log('version', requireFromRoot('dual-lib/package.json').version);
} finally {
  rmSync(root, { recursive: true, force: true });
}
```

Run `node modules.mjs`. Expected output:

```text
undefined undefined undefined true
require picks cjs
import picks esm
deep import blocked: ERR_PACKAGE_PATH_NOT_EXPORTED
version 1.0.0
```

The same package name gives a different file depending on how it is loaded: that is conditional exports, and it
is also how the dual-package hazard happens. `internal.js` exists on disk, but `"exports"` doesn't list it, so
Node refuses to load it.

## Interview questions

These answers were run on Node.js 24.22.3.

**Q: Two files `require('./counter')`. Do they share its state?**
Yes. A module runs once and its `module.exports` is cached by resolved path, so both got the same object
(`c1 === c2` was `true`), and the second `inc()` returned `2`. That's why a module works as a singleton, and why
module-level state leaks between tests that share a process.

**Q: How do you load a fresh copy of a CommonJS module, for example in a test?**
Delete it from the cache: `delete require.cache[require.resolve('./counter')]`. The next `require` ran the file
again, giving a new object whose counter started at `1`, while the old copy carried on at `3`. Code that kept the old
reference still uses it, so prefer factories (`createCounter()`) over module-level state. ES modules have no
equivalent cache to clear.

**Q: `a.js` requires `b.js`, which requires `a.js`. What does `b` see?**
A **partial** export: `b` got `a`'s `exports` as they were when `a` paused at its `require` call, so `a.done` was
`false` in `b`, and only later `true`. Node returns the unfinished object instead of looping. Break the cycle by
moving the shared code into a third module, or by reading the value later, inside a function, rather than at load
time.

**Q: Why does `exports = { hello }` export nothing?**
`exports` is just a local variable that starts out pointing at `module.exports`. Reassigning it points the
variable elsewhere, and `require` still returns the original `module.exports`: the result was `{}`. Either add
properties (`exports.hello = ...`) or assign `module.exports = { hello }`.

**Q: How do you import a JSON file in an ES module?**
With an import attribute: `import cfg from './config.json' with { type: 'json' };` worked. Without it, Node throws
`TypeError [ERR_IMPORT_ATTRIBUTE_MISSING]: Module "file:///.../config.json" needs an import attribute of
"type: json"`, naming the file by its full resolved URL. The attribute makes it explicit that the file is data,
not code. In CommonJS, `require('./config.json')` works as it is.

**Q: Your code moved to ESM and `__dirname` now throws. What replaces it?**
`ReferenceError: __dirname is not defined in ES module scope`. Use `import.meta.dirname` and
`import.meta.filename` (available in Node 24), or derive them from `import.meta.url` with `fileURLToPath` on older
versions.

## Practise it

**Practice:** Take a small CommonJS library with `module.exports = { parse }` and convert it to ESM. Add
`"type": "module"` and an `"exports"` map, fix the relative imports, replace `__dirname`, and write two `node:test`
tests for `parse`. Then explain whether existing CommonJS users can still `require` it, and why.

## References
- [Node.js packages: `"type"`, `"exports"` and `"imports"`](https://nodejs.org/docs/latest-v24.x/api/packages.html)
- [ECMAScript modules in Node.js](https://nodejs.org/docs/latest-v24.x/api/esm.html)
- [CommonJS modules and `require(esm)`](https://nodejs.org/docs/latest-v24.x/api/modules.html)
- [About semantic versioning (npm)](https://docs.npmjs.com/about-semantic-versioning)
- [`npm ci`](https://docs.npmjs.com/cli/v11/commands/npm-ci)
- [The `node:test` test runner](https://nodejs.org/docs/latest-v24.x/api/test.html)
