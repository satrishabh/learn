**Baseline:** TypeScript 7.0 (the example also passes on 6.0), Zod 4.6, Node.js 24.
**Prerequisites:** *TypeScript essentials* and *Auth, guards and testing*.

## What you will learn
You will make the compiler prove that every case is handled, derive new types from existing ones instead of
copying them, and get static types and runtime validation from a single schema.

## Discriminated unions and exhaustive checks
A **discriminated union** is a union of object types that share a literal property, the *discriminant*, such
as `type: 'enrolled' | 'completed' | 'reset'`. After `switch (e.type)`, each `case` narrows `e` to one member,
so `e.lessonId` only compiles where it exists.

Add a `default` branch that assigns `e` to a variable of type `never`. While every case is handled, `e` *is*
`never` there, so the assignment compiles. Add a new event type and forget a case, and the build fails at
exactly that line. That turns "we forgot to handle the new event" from a production bug into a compile error.

## Types computed from types
- **Indexed access** `LessonEvent['type']` gives the union of all discriminants.
- **`Extract<U, X>`** keeps the members of `U` assignable to `X`: `Extract<LessonEvent, { type: 'completed' }>`.
- **Mapped types** loop over keys: `{ [K in Keys]: ... }`. With an `as` clause they can rename keys, and
  **template literal types** build the new names: `` `get${Capitalize<K>}` ``.
- **Conditional types** choose a type: `T extends U ? X : Y`. Inside one, **`infer`** captures part of a
  type, such as a function's parameter. That's how `ReturnType` and `Parameters` are built.

The trap: these types are proofs about your code, not about your data. `as Getters<T>` in the example is a
promise you make to the compiler, and it can't check it. Keep such casts few and small, and test the code behind
them.

## `satisfies`: check without widening
`const x: Record<string, Colour> = {...}` checks the object but widens its type, so `x.ADVANCED` becomes
`Colour | undefined` under `noUncheckedIndexedAccess`, and a typo such as `x.ADVANCD` still compiles.
`const x = {...} satisfies Record<string, Colour>` checks the same rule but keeps the exact inferred type:
the keys are known, and each value keeps its literal type.

## One schema for both worlds
Types vanish at run time (see *DTO validation and persistence*). **Zod** inverts the usual order: write a
runtime schema, and derive the static type from it with `z.infer<typeof Schema>`. Use `parse` to throw on bad
input and `safeParse` to get a result object instead. Zod suits configuration, messages from queues and
plain-TypeScript services. In Nest controllers, class-validator DTOs remain the common choice.

## Worked example
In an empty folder, run `npm init -y`, `npm pkg set type=module` and `npm install zod typescript`. Save as
`types.ts`:

```typescript
import { z } from 'zod';

// 1. A discriminated union, checked exhaustively
type LessonEvent =
  | { type: 'enrolled'; userId: string; topic: string }
  | { type: 'completed'; userId: string; lessonId: number; score: number }
  | { type: 'reset'; userId: string };

function describe(e: LessonEvent): string {
  switch (e.type) {
    case 'enrolled':
      return `${e.userId} enrolled in ${e.topic}`;
    case 'completed':
      return `${e.userId} completed lesson ${e.lessonId} (${e.score}%)`;
    case 'reset':
      return `${e.userId} reset their progress`;
    default: {
      const unhandled: never = e; // a new event type makes this line fail to compile
      throw new Error(`unhandled event ${JSON.stringify(unhandled)}`);
    }
  }
}

// 2. Conditional types with infer, and Extract
type EventOf<T extends LessonEvent['type']> = Extract<LessonEvent, { type: T }>;
type Payload<F> = F extends (event: infer E) => unknown ? E : never;
type Handlers = { [K in LessonEvent['type']]: (event: EventOf<K>) => void };

// 3. A mapped type with key remapping and template literal types
type Getters<T> = { [K in keyof T & string as `get${Capitalize<K>}`]: () => T[K] };

function getters<T extends object>(obj: T): Getters<T> {
  const out: Record<string, () => unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    out[`get${key[0].toUpperCase()}${key.slice(1)}`] = () => value;
  }
  return out as Getters<T>;
}

// 4. satisfies: check against a type, keep the narrower inferred type
const stageColours = {
  STARTER: 'green',
  INTERMEDIATE: 'amber',
  ADVANCED: 'red',
} satisfies Record<string, 'green' | 'amber' | 'red'>;

// 5. A runtime schema that is also the static type
const LessonSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string().min(1),
  step: z.number().int().positive(),
});
type Lesson = z.infer<typeof LessonSchema>;

const handlers: Handlers = {
  enrolled: (e) => console.log('handler:', e.topic),
  completed: (e) => console.log('handler:', e.score),
  reset: () => console.log('handler: reset'),
};
const completed: Payload<Handlers['completed']> = { type: 'completed', userId: 'asha', lessonId: 132, score: 90 };

console.log(describe({ type: 'enrolled', userId: 'asha', topic: 'typescript-nestjs' }));
console.log(describe(completed));
handlers.completed(completed);

const lesson: Lesson = LessonSchema.parse({ slug: 'advanced-types', title: 'Advanced types', step: 5 });
console.log(getters(lesson).getTitle());
console.log(stageColours.ADVANCED.toUpperCase());

const bad = LessonSchema.safeParse({ slug: 'Advanced Types', title: '', step: 0 });
if (!bad.success) console.log(bad.error.issues.map((i) => `${i.path.join('.')}: ${i.code}`));
```

Type-check, then run. Node.js 24 runs `.ts` files by stripping the types, without checking them:

```bash
npx tsc --strict --target es2022 --module nodenext --noEmit types.ts
node types.ts
```

Expected output:

```text
asha enrolled in typescript-nestjs
asha completed lesson 132 (90%)
handler: 90
Advanced types
RED
[ 'slug: invalid_format', 'title: too_small', 'step: too_small' ]
```

## Practice and self-review
- Add `| { type: 'paused'; userId: string }` to `LessonEvent` and run `tsc`. Which two places fail, and why
  is each one useful?
- Hover over `Payload<Handlers['completed']>` in your editor. Explain how `infer E` produced that type.
- Call `getters(lesson).getTitel()`. What does the compiler say?
- Replace `satisfies` with a type annotation `: Record<string, ...>`. What happens to `stageColours.ADVANCD`?
- Write `type Setters<T>` that produces `setTitle(value: string): void` and so on.

## References
- [TypeScript handbook: narrowing](https://www.typescriptlang.org/docs/handbook/2/narrowing.html)
- [TypeScript handbook: conditional types](https://www.typescriptlang.org/docs/handbook/2/conditional-types.html)
- [TypeScript handbook: mapped types](https://www.typescriptlang.org/docs/handbook/2/mapped-types.html)
- [Zod documentation](https://zod.dev/)
