**Baseline:** TypeScript 7.0 with `strict` on, run on Node.js 24. **Prerequisites:** JavaScript core (step 2).

TypeScript questions test one idea above all: types describe values at **compile time** and then disappear. A
strong answer always says what the compiler checks and what is left at run time.

## Structural typing

TypeScript compares types by their **shape**, not their name. Any value with the right properties is
assignable, even if it was never declared as that type. Two interfaces with the same members are
interchangeable. Java and C# use nominal typing, so this surprises people coming from them.

**Trap:** **excess property checks** only apply to a fresh object literal. `const u: User = { id: 1, name: 'A',
extra: true }` is an error, but assigning a variable that holds the same object is not.

## `any`, `unknown` and `never`

| Type | Meaning | You can |
|---|---|---|
| `any` | Turn type checking off for this value | Do anything with it, and the errors spread silently |
| `unknown` | "Some value; I don't know what yet" | Nothing until you narrow it |
| `never` | No value can have this type | Use it for code that can't be reached, and for exhaustive checks |

**Rule to quote:** "Data from outside, such as `JSON.parse`, a request body or a message, is `unknown` until I
validate it. I avoid `any`, because it switches off checking everywhere the value flows."

## Narrowing

The compiler narrows a union type inside a branch when you test it:

- `typeof x === 'string'`, `x instanceof Date`, `Array.isArray(x)`, `'id' in x`, and checks for `null`.
- **Discriminated unions:** each member has a literal field such as `kind: 'card'`. A `switch` on `kind` narrows
  to one member. Assigning the leftover value to a `never` variable in `default` makes the compiler fail when
  someone adds a member and forgets a case.
- **Type predicates:** `function isUser(v: unknown): v is User` is a function you write that narrows its argument.
  The compiler trusts it, so the run-time check inside must be correct.

## Generics

Generics let a function or type work for many types while keeping the link between input and output.

- `function first<T>(items: T[]): T | undefined` returns the element type, not `any`.
- **Constraints** limit what `T` can be: `K extends keyof T` means "one of `T`'s keys", so
  `pluck(users, 'name')` returns `string[]`, and a misspelt key is a compile error.
- Don't add a type parameter that appears only once. `function log<T>(x: T): void` is no better than `unknown`.

## Utility and mapped types

Know the common built-ins and what they do: `Partial<T>`, `Required<T>`, `Readonly<T>`, `Pick<T, K>`,
`Omit<T, K>`, `Record<K, V>`, `ReturnType<F>`, `Parameters<F>`, `Awaited<T>`, `NonNullable<T>`. Most are
**mapped types** (`{ [P in keyof T]?: T[P] }`) or **conditional types** (`T extends U ? X : Y`). Being able to
write `Partial` yourself is a common follow-up.

## `satisfies`, `as` and annotations

- A **type annotation** (`const x: T = ...`) checks the value and then **widens** the variable to `T`.
- `satisfies T` checks the value against `T` but keeps the narrower type the compiler inferred, such as literal
  keys and values.
- `as T` is an **assertion**: you tell the compiler to trust you. It checks nothing at run time. Use it rarely and
  never on unvalidated input.

## Type erasure: what exists at run time

Interfaces, type aliases, generics and annotations are removed. So:

- You can't check `x instanceof User` when `User` is an interface. Check the shape instead, or use a class.
- `JSON.parse(body) as User` proves nothing. Validate external data at the boundary with a schema library such as
  Zod, or `class-validator` in NestJS, and derive the type from the schema.
- TypeScript's `private` keyword is checked only by the compiler. JavaScript `#private` fields are enforced at run
  time.

**Node 24 and erasable syntax.** `node file.ts` replaces type syntax with whitespace and runs the result. It
never type-checks, and it does not read `tsconfig.json`. Syntax that needs code generation, such as `enum`,
`namespace` with run-time code, and constructor **parameter properties**, fails with
`ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX`. The `erasableSyntaxOnly` compiler option makes `tsc` reject that syntax too,
and `verbatimModuleSyntax` makes you write `import type` for imports that are only types.

## Worked example

Save as `types.ts`.

```ts
// Discriminated union: the `kind` field tells TypeScript which member it has.
type Payment =
  | { kind: 'card'; last4: string }
  | { kind: 'upi'; vpa: string }
  | { kind: 'cash' };

function describe(payment: Payment): string {
  switch (payment.kind) {
    case 'card': return `card ending ${payment.last4}`;
    case 'upi': return `UPI ${payment.vpa}`;
    case 'cash': return 'cash';
    default: {
      const unreachable: never = payment; // compile error if a new kind is not handled
      return unreachable;
    }
  }
}

// unknown forces you to narrow before use; a type guard does the narrowing.
interface User { id: number; name: string }
function isUser(value: unknown): value is User {
  return typeof value === 'object' && value !== null
    && typeof (value as { id?: unknown }).id === 'number'
    && typeof (value as { name?: unknown }).name === 'string';
}

// Generics with a constraint: K must be a key of T, and the return type follows.
function pluck<T, K extends keyof T>(items: readonly T[], key: K): T[K][] {
  return items.map((item) => item[key]);
}

// Utility types build new types from old ones.
type UserPatch = Partial<Omit<User, 'id'>>;
const patch: UserPatch = { name: 'Asha' };

// satisfies checks the shape but keeps the narrower literal types.
const routes = {
  home: '/',
  user: '/users/:id',
} satisfies Record<string, `/${string}`>;
type RouteName = keyof typeof routes; // 'home' | 'user', not string

// Structural typing: any object with the right shape is a User.
const fromApi = JSON.parse('{"id": 7, "name": "Ravi", "role": "admin"}');
const users: User[] = [{ id: 1, name: 'Asha' }];
if (isUser(fromApi)) users.push(fromApi);

console.log(describe({ kind: 'card', last4: '4242' }), '|', describe({ kind: 'cash' }));
console.log(pluck(users, 'name'));
console.log(isUser({ id: '7', name: 'Ravi' }), patch);
const route: RouteName = 'user';
console.log(routes[route].toUpperCase());

// Types are erased: at run time there is no `User` and no type check.
const wrong = JSON.parse('{"id": "not a number"}') as User;
console.log(typeof wrong.id, typeof (globalThis as Record<string, unknown>).User);
```

Run `node types.ts`. Expected output:

```text
card ending 4242 | cash
[ 'Asha', 'Ravi' ]
false { name: 'Asha' }
/USERS/:ID
string undefined
```

The last line shows erasure: the `as User` assertion compiled, but `id` is still a string. Delete the `'cash'`
case and run `tsc --noEmit --strict types.ts`: the compiler reports that `{ kind: "cash"; }` is not assignable to
`never`. `node types.ts` still runs, because Node does not check types.

## Practise it

**Practice:** Write your own `MyPartial<T>` and `MyReadonly<T>` as mapped types. Then write a function
`parseOrder(input: unknown): Order` that validates the shape by hand, throws a helpful error on bad input, and
needs no `as` or `any`.

## References
- [Narrowing (TypeScript handbook)](https://www.typescriptlang.org/docs/handbook/2/narrowing.html)
- [Generics (TypeScript handbook)](https://www.typescriptlang.org/docs/handbook/2/generics.html)
- [Utility types](https://www.typescriptlang.org/docs/handbook/utility-types.html)
- [Type compatibility and structural typing](https://www.typescriptlang.org/docs/handbook/type-compatibility.html)
- [The `satisfies` operator (TypeScript 4.9 release notes)](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-4-9.html)
- [`erasableSyntaxOnly`](https://www.typescriptlang.org/tsconfig/#erasableSyntaxOnly)
- [Node.js: type stripping](https://nodejs.org/docs/latest-v24.x/api/typescript.html)
