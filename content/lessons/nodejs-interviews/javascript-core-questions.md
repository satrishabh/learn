**Baseline:** Node.js 24. **Prerequisites:** JavaScript basics.

Screening calls often open with JavaScript language questions. They sound simple, but each has a precise answer
and a common trap. Answer in terms of the language rules, not "JavaScript is weird".

## Types, `==` and `===`

JavaScript has seven primitive types (`string`, `number`, `bigint`, `boolean`, `undefined`, `null`, `symbol`) and
objects. Functions and arrays are objects.

- `===` (strict equality) compares without converting types. Two objects are equal only if they are the **same
  object**.
- `==` (loose equality) converts types first, with rules that are hard to remember: `0 == ''` is `true`, and
  `null == undefined` is `true`, but `null == 0` is `false`.
- `Object.is` is like `===` except that `Object.is(NaN, NaN)` is `true` and `Object.is(0, -0)` is `false`.

**Rule to quote:** "I use `===` everywhere. The one common exception is `value == null`, which checks for both
`null` and `undefined`."

**Trap:** `typeof null` is `'object'`, a bug from the first version of the language that can't be fixed now.
`typeof []` is also `'object'`. Use `Array.isArray`.

**Trap:** `+` with an object or array converts both sides to primitives, so `[1, 2] + [3]` is the string `'1,23'`.

## Scope, hoisting and the temporal dead zone

- `var` is **function-scoped**. Its declaration is hoisted and set to `undefined`, so reading it early gives
  `undefined`.
- `let`, `const` and `class` are **block-scoped**. They are hoisted too, but not initialised. Reading one before
  its declaration throws a `ReferenceError`. The gap between the start of the block and the declaration is the
  **temporal dead zone** (TDZ).
- **Function declarations** are hoisted whole, so you can call them before the line that declares them. Function
  expressions and arrow functions assigned to a variable follow that variable's rules.
- `const` stops the variable being reassigned. It does not make the object immutable; use `Object.freeze` for a
  shallow freeze.

## Closures

A **closure** is a function together with the variables in scope where it was created. The function keeps those
variables alive, and it sees their **current** values, not a copy taken when it was created.

The classic question: a `for` loop with `var i` pushes three arrow functions that return `i`. All three return
`3`, because there is one `i` for the whole function. With `let`, each iteration gets a fresh binding, so they
return `0`, `1` and `2`.

Closures give you private state (a counter, a memoised cache) without classes. **Trap:** a long-lived closure
keeps everything it references alive, which is a common cause of memory leaks (step 8).

## `this` is decided by the call

For a normal function, `this` depends on **how** the function is called, not where it is defined. Quote the rules
in order of priority:

1. **`new`:** `new Fn()` creates an object and binds `this` to it.
2. **Explicit:** `fn.call(obj)`, `fn.apply(obj)`, or a function returned by `fn.bind(obj)`.
3. **Implicit:** `obj.method()` binds `this` to `obj`.
4. **Default:** a plain call `fn()` gets `undefined` in strict mode (ES modules and class bodies are always
   strict), or the global object in sloppy mode.

**Arrow functions** have no `this` of their own. They use the `this` of the scope they were written in, which is
why they work as callbacks inside methods.

**Trap:** passing a method as a callback, such as `setTimeout(user.greet, 10)`, loses `this`, because the call is
no longer `user.greet()`. In Node, the timer calls it with `this` set to its `Timeout` object, so `this.name` is
`undefined` rather than an error. Fix it with `bind`, an arrow wrapper, or a class field holding an arrow function.

At the top level of a CommonJS module, `this` is `module.exports`. At the top level of an ES module, it is
`undefined`.

## Prototypes and classes

Every object has a hidden link to a **prototype**. When a property isn't found on the object, the lookup follows
the prototype chain. `class` is syntax over this model: methods live on `Class.prototype`, and `extends` links one
prototype to another. A class is still a function (`typeof Dog === 'function'`).

- `#name` fields are **really private**: the engine enforces them at run time, and they don't appear in
  `Object.keys` or `JSON.stringify`. TypeScript's `private` keyword is only checked at compile time.
- Instance methods are shared through the prototype. Arrow functions in class fields are created once per
  instance, which costs memory but keeps `this` bound.

## Worked example

Save as `core.js`.

```js
'use strict';

// 1. Equality and coercion
console.log(0 == '', null == undefined, null == 0, NaN === NaN, Object.is(NaN, NaN));
console.log(typeof null, typeof [], Array.isArray([]), [1, 2] + [3]);

// 2. Hoisting and the temporal dead zone
console.log(typeof hoistedVar, hoistedFn());
try {
  console.log(tdz);
} catch (err) {
  console.log(err.name);
}
var hoistedVar = 'set later';
function hoistedFn() { return 'function declarations are hoisted whole'; }
let tdz = 'too late';

// 3. Closures capture variables, not values
const withVar = [];
const withLet = [];
for (var i = 0; i < 3; i++) withVar.push(() => i);
for (let j = 0; j < 3; j++) withLet.push(() => j);
console.log(withVar.map((f) => f()), withLet.map((f) => f()));

function counter() {
  let count = 0;
  return () => ++count;
}
const next = counter();
next();
console.log('counter', next());

// 4. `this` is decided by the call site (except for arrow functions)
const account = {
  owner: 'Asha',
  name() { return this?.owner; },
  later() { return [1].map(() => this.owner); },
};
const detached = account.name;
console.log(account.name(), detached(), detached.call({ owner: 'Ravi' }), account.later());

// 5. Classes are syntax over prototypes
class Animal {
  #secret = 'hidden';
  constructor(name) { this.name = name; }
  speak() { return `${this.name} makes a sound`; }
}
class Dog extends Animal {
  speak() { return `${super.speak()}, then barks`; }
}
const rex = new Dog('Rex');
console.log(rex.speak());
console.log(Object.getPrototypeOf(rex) === Dog.prototype, Object.getPrototypeOf(Dog.prototype) === Animal.prototype, typeof Dog);
console.log(Object.keys(rex));
```

Run `node core.js`. Expected output:

```text
true true false false true
object object true 1,23
undefined function declarations are hoisted whole
ReferenceError
[ 3, 3, 3 ] [ 0, 1, 2 ]
counter 2
Asha undefined Ravi [ 'Asha' ]
Rex makes a sound, then barks
true true function
[ 'name' ]
```

`detached()` returns `undefined` because, in strict mode, a plain call gets `this === undefined`, and `this?.owner`
avoids the `TypeError` that `this.owner` would throw. The last line shows that `#secret` is not an ordinary
property.

## Interview questions

These answers were run on Node.js 24.22.3.

**Q: What does `[10, 1, 3].sort()` return?**
`[1, 10, 3]`. With no comparator, `sort` converts elements to strings and compares them as text. Pass
`(a, b) => a - b` for numbers. `sort` also mutates the array; `toSorted` (ES2023) returns a sorted copy and leaves
the original as `[10, 1, 3]`.

**Q: What is `['1', '2', '3'].map(parseInt)`?**
`[1, NaN, NaN]`. `map` passes `(value, index, array)`, so the calls are `parseInt('1', 0)`, `parseInt('2', 1)` and
`parseInt('3', 2)`: radix 1 is invalid, and `3` isn't a binary digit. Use `.map(Number)` or
`.map((s) => parseInt(s, 10))`.

**Q: What is `Number.MAX_SAFE_INTEGER + 2`?**
`9007199254740992`, not `...993`. Numbers are 64-bit floats, exact only up to 2^53 − 1, and
`Number.isSafeInteger(2 ** 53)` is `false`. Use `BigInt` for larger integers (`2n ** 53n + 1n` is
`9007199254740993n`), and keep 64-bit database ids as strings in JSON.

**Q: What does `JSON.stringify` do with `undefined`, functions, dates, `Map`s, `NaN` and `BigInt`?**
Properties holding `undefined` or a function are dropped, but inside an array they become `null`. A `Date` becomes
its ISO string, a `Map` becomes `{}`, and `NaN` becomes `null`. A `BigInt` throws
`TypeError: Do not know how to serialize a BigInt`. Convert those types yourself before serialising.

**Q: How do you deep-copy an object?**
`{ ...obj }` and `Object.assign` copy only the top level: after changing a nested item in the original, the spread
copy showed `changed`. `structuredClone(obj)` copies deeply and keeps types such as `Date` and `Map` (the clone kept
`a` and a real `Date`). It can't copy functions: `DataCloneError: f() {} could not be cloned.`
`JSON.parse(JSON.stringify(obj))` is the old trick, with all the losses above.

**Q: `for...in` or `for...of` over an array?**
`for...of` gives the values, `['a', 'b']`. `for...in` gives the **keys as strings**, including inherited
enumerable properties: with a property added to `Array.prototype`, it gave `['0', '1', 'extra']`. Use `for...of`
(or `entries()` when you need the index) for arrays, and `for...in` only for plain objects, if at all.

## Practise it

**Practice:** Explain each line of the output aloud. Then write a `Timer` class with a `start` method that calls
`setInterval(this.tick, 1000)`, and explain why `tick` sees the wrong `this`. Fix it in two different ways, and
say which you prefer and why.

## References
- [Equality comparisons and sameness (MDN)](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Equality_comparisons_and_sameness)
- [`let` and the temporal dead zone (MDN)](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/let)
- [Closures (MDN)](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Closures)
- [`this` (MDN)](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/this)
- [Inheritance and the prototype chain (MDN)](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Inheritance_and_the_prototype_chain)
