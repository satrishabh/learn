**Baseline:** Node.js 24 and TypeScript 7.0. **Prerequisites:** the Coding Interviews track; TypeScript types
(step 5).

In a coding round, the algorithm matters most, but the TypeScript you write is judged too. Clean, typed code with
no hidden coercion bugs is a strong signal. This lesson covers the toolkit, the traps, and the "implement this
utility" questions that Node.js interviews like.

## Choose the right structure quickly

| You need | Use | Avoid |
|---|---|---|
| Count or look up by key | `Map<K, V>` | A plain object with keys like `__proto__` or `constructor` |
| Seen-before checks | `Set<T>` | `array.includes` inside a loop (O(n) each time) |
| Stack | An array with `push` and `pop` | `shift` and `unshift`, which are O(n) |
| Queue for BFS | An array plus a head index | `shift()` on every step |
| Least recently used order | `Map`, which keeps insertion order | A separate array of keys |
| Top-k or next-smallest | A small binary heap you write, or sorting when n is small | Sorting again for each query |
| A record with fixed fields | A `type` or `interface` | `any` or an untyped object |
| Build a string | An array and `join`, or `+=` (engines optimise it) | Worrying about it before the algorithm works |

JavaScript has no built-in heap or ordered tree. Say so, and either write a short heap or, if the interviewer
agrees, assume one exists and focus on the algorithm.

## Traps that cost points

- **Sorting numbers.** `array.sort()` with no comparator compares **strings**, so `[10, 9, 1].sort()` gives
  `[1, 10, 9]`. Always pass `(a, b) => a - b` for numbers. Since ES2019, `sort` is stable. `toSorted` returns a
  new array instead of changing the original.
- **Numbers are 64-bit floats.** `0.1 + 0.2 !== 0.3`, so compare money in integer cents. Integers are exact only
  up to `Number.MAX_SAFE_INTEGER` (2^53 - 1). Use `bigint` beyond that.
- **`map(parseInt)`.** `map` passes the index as the second argument, which `parseInt` reads as the radix. Use
  `map(Number)` or an arrow function.
- **Truthiness.** `if (count)` is false for `0`, and `if (name)` is false for `''`. Check `=== undefined` or use
  `??` instead of `||` when 0 or an empty string is a valid value.
- **Objects as maps.** `{}` has a prototype, so `'toString' in {}` is true. Use `Map`, or `Object.create(null)`.
  Object keys are strings (or symbols), so `obj[1]` and `obj['1']` are the same key.
- **Copies.** Spread (`{ ...a }`, `[...a]`) is shallow. `structuredClone` makes a deep copy of plain data.
- **Recursion depth.** Deep recursion on a large input can throw `RangeError: Maximum call stack size exceeded`.
  Mention an iterative version with an explicit stack.
- **`async` in the loop.** `forEach` doesn't wait for `async` callbacks (step 4).

## Typical "implement it" questions

Node.js rounds often replace a pure algorithm with a small utility. Know how to write each in 10 to 15 minutes:

- **`debounce(fn, ms)`** and **`throttle(fn, ms)`**, with the timer stored in a closure.
- **`promisify`** for an error-first callback function.
- **`Promise.all` from scratch:** results in input order, reject on the first error, resolve `[]` for an empty
  input.
- **A concurrency limiter** (step 4) and **`retry` with exponential back-off**.
- **An `EventEmitter`** with `on`, `off`, `once` and `emit`.
- **An LRU cache**, shown below.

For each, say the edge cases before you code: empty input, errors, `this`, and what happens when it is called
again before the last call finished.

## Talk about complexity in JavaScript terms

Know the costs behind the calls. `Map` and `Set` operations are O(1) on average. `array.includes`, `indexOf` and
`shift` are O(n). `slice` and spread copy the array, so they are O(n). `sort` is O(n log n). Saying "this
`includes` makes the loop O(n²), so I'll use a `Set`" shows that you understand what the code does.

## Worked example: an LRU cache

**Problem:** implement a least-recently-used cache with a fixed capacity. `get(key)` returns the value or
`undefined`, and marks the key as recently used. `set(key, value)` adds or updates a key, and evicts the least
recently used key when the cache is full. Both must be O(1).

**Approach:** a `Map` iterates in insertion order. To mark a key as recently used, delete it and set it again,
which moves it to the end. The first key in the map is then always the least recently used one. In other
languages you'd combine a hash map with a doubly linked list; say that you know this, and that `Map` gives you
the same behaviour here.

Save as `lru-cache.ts`.

```ts
// A Map remembers insertion order, so the first key is the least recently used one.
class LruCache<K, V> {
  readonly #capacity: number;
  readonly #entries = new Map<K, V>();

  constructor(capacity: number) {
    if (!Number.isInteger(capacity) || capacity < 1) {
      throw new RangeError(`capacity must be a positive integer, got ${capacity}`);
    }
    this.#capacity = capacity;
  }

  get(key: K): V | undefined {
    if (!this.#entries.has(key)) return undefined;
    const value = this.#entries.get(key) as V; // has() proved the key exists, even if the value is undefined
    this.#entries.delete(key);                 // move to the most recently used end
    this.#entries.set(key, value);
    return value;
  }

  set(key: K, value: V): void {
    this.#entries.delete(key);
    this.#entries.set(key, value);
    if (this.#entries.size > this.#capacity) {
      const oldest = this.#entries.keys().next();
      if (!oldest.done) this.#entries.delete(oldest.value);
    }
  }

  keys(): K[] {
    return [...this.#entries.keys()];
  }
}

const cache = new LruCache<string, number>(2);
cache.set('a', 1);
cache.set('b', 2);
cache.get('a');      // a is now the most recent
cache.set('c', 3);   // evicts b, the least recently used
console.log(cache.keys(), cache.get('b'), cache.get('a'));

try {
  new LruCache<string, number>(0);
} catch (err) {
  console.log((err as Error).message);
}

// Traps worth saying aloud in a JavaScript coding round
console.log([10, 9, 1].sort(), [10, 9, 1].sort((x, y) => x - y));
console.log(0.1 + 0.2 === 0.3, Number.MAX_SAFE_INTEGER + 2, BigInt(Number.MAX_SAFE_INTEGER) + 2n);
console.log(['1', '2', '3'].map(Number), ['1', '2', '3'].map(parseInt));
```

Run `node lru-cache.ts`. Expected output:

```text
[ 'a', 'c' ] undefined 1
capacity must be a positive integer, got 0
[ 1, 10, 9 ] [ 1, 9, 10 ]
false 9007199254740992 9007199254740993n
[ 1, 2, 3 ] [ 1, NaN, NaN ]
```

The class uses only erasable syntax (`#private` fields, not constructor parameter properties), so Node runs it
directly; `tsc --noEmit --strict lru-cache.ts` also passes. `Number.MAX_SAFE_INTEGER + 2` should be
9007199254740993, but that number can't be represented as a `number`; the `bigint` sum is exact.

**Tests to say aloud:** capacity 1, updating an existing key (it must not evict anything), getting a missing key,
and a cached value that is itself `undefined`.

## Interview questions

These answers were run on Node.js 24.22.3.

**Q: Why does `new Array(3).fill([])` make every row change together?**
`fill` puts the **same** array object in every slot, so pushing to row 0 gave `[["x"],["x"],["x"]]`. Create a new row
per slot: `Array.from({ length: 3 }, () => [])` gave `[["x"],[],[]]`.

**Q: What does `Array(3).map((_, i) => i)` return?**
`[ <3 empty items> ]`, not `[0, 1, 2]`. `Array(3)` makes an array with three **holes**, and `map`, `forEach` and
`filter` skip holes. `Array.from({ length: 3 }, (_, i) => i)` or `[...Array(3).keys()]` gave `[0, 1, 2]`.

**Q: How do you reverse a string that may contain emoji?**
Not with `split('')`. Strings are UTF-16, and `'a👍'.length` is `3`: the emoji is two code units, and
`split('').reverse()` separated them into broken halves (`"\udc4d\ud83da"`). Spread iterates by code point:
`[...s].reverse().join('')` gave `'👍a'`. Accented letters built from combining marks need `Intl.Segmenter` to stay
intact.

**Q: Is `Math.max(...numbers)` safe for any array?**
No. Spreading passes every element as an argument, and arguments go on the stack: 100,000 numbers worked, 1,000,000
threw `RangeError: Maximum call stack size exceeded`. Use a loop or `reduce` for large arrays. Note also that
`Math.max()` with no arguments is `-Infinity`, and `Math.min()` is `Infinity`.

**Q: Why does `[NaN].indexOf(NaN)` return `-1`?**
`indexOf` uses `===`, and `NaN === NaN` is false. `includes` uses SameValueZero, which treats `NaN` as equal to
itself, so `[NaN].includes(NaN)` is `true`. Use `Number.isNaN` to test a single value.

**Q: In what order does `Object.keys({ b: 1, 2: 1, a: 1, 1: 1 })` list the keys?**
`['1', '2', 'b', 'a']`: integer-like keys come first in ascending order, then string keys in insertion order. A
`Map` keeps pure insertion order and the original key types (`['b', 2, 'a', 1]`), so use it when order or numeric
keys matter.

## Practise it

**Practice:** Implement `debounce(fn, ms)` in TypeScript in under 15 minutes, while talking. Keep the arguments'
types with generics, make the last call win, and add a `cancel()` method. Then review your code against the trap
list above.

## References
- [`Map` (MDN)](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Map)
- [`Array.prototype.sort()` (MDN)](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/sort)
- [`Number.MAX_SAFE_INTEGER` (MDN)](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Number/MAX_SAFE_INTEGER)
- [Generics (TypeScript handbook)](https://www.typescriptlang.org/docs/handbook/2/generics.html)
