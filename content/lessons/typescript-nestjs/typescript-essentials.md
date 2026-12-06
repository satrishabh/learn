**Baseline:** TypeScript 7.0 (the example also passes on 6.0), Node.js 24. **Prerequisites:** Modern JavaScript (`const`, arrow functions, objects, arrays) and Node.js installed.

## What you will learn
How TypeScript checks code before it runs, and the types you will use daily in NestJS: object shapes, unions, narrowing, generics and utility types.

## Checked, then erased
The compiler, `tsc`, checks your types and outputs plain JavaScript. Types do not exist at runtime, so data from an HTTP request still needs runtime validation (see *DTO validation and persistence*). Keep `"strict": true` on in every project. It has been the default since TypeScript 6.0, but writing it in `tsconfig.json` makes it explicit for older compilers. It includes `strictNullChecks`, which makes `undefined` a separate type and catches many real bugs.

## Shapes, unions and narrowing
- An `interface` or `type` describes an object. `?` marks an optional property, whose type includes `undefined`.
- A **union** such as `'STARTER' | 'ADVANCED'` lists allowed values, so a typo becomes a compile error.
- **Narrowing**: after `typeof input === 'number'`, the compiler knows `input` is a number. `typeof`, truthiness checks and `in` all narrow unions.

## Generics and utility types
`first<T>(items: T[]): T | undefined` works for any array and keeps the element type. `Partial<T>` makes every property optional, `Pick<T, K>` keeps some, and `Record<K, V>` maps keys to values. Build update payloads from them instead of copying interfaces.

## Worked example
In an empty folder outside any project, save as `essentials.ts`. (`tsc` refuses file names on the command line when it finds a `tsconfig.json` in that folder or above it; `--ignoreConfig` skips the check.)

```typescript
type Level = 'STARTER' | 'INTERMEDIATE' | 'ADVANCED';

interface Lesson {
  id: number;
  title: string;
  level: Level;
  tags?: string[];
}

function parseId(input: string | number): number {
  if (typeof input === 'number') return input; // narrowed to number
  const id = Number.parseInt(input, 10); // narrowed to string
  if (Number.isNaN(id)) throw new Error(`not an id: ${input}`);
  return id;
}

function first<T>(items: T[]): T | undefined {
  return items[0];
}

function describe(lesson: Lesson): string {
  const tags = lesson.tags ? lesson.tags.join(', ') : 'no tags';
  return `${lesson.id}: ${lesson.title} [${lesson.level}] (${tags})`;
}

const lessons: Lesson[] = [
  { id: parseId('1'), title: 'Types', level: 'STARTER', tags: ['basics'] },
  { id: parseId(2), title: 'Narrowing', level: 'STARTER' },
];
const patch: Partial<Pick<Lesson, 'title' | 'tags'>> = { title: 'Generics' };

const lesson = first(lessons); // Lesson | undefined
if (lesson) console.log(describe({ ...lesson, ...patch }));
console.log(describe(lessons[1]));
```

Type-check, then run:

```bash
npm install --save-dev typescript
npx tsc --strict --target es2022 --noEmit essentials.ts
node essentials.ts
```

Recent Node.js versions run `.ts` files by stripping types; some older releases need the `--experimental-strip-types` flag. Stripping does not type-check, so keep the `tsc` step.

Expected output:

```text
1: Generics [STARTER] (basics)
2: Narrowing [STARTER] (no tags)
```

## Practice and self-review
1. Change a `level` to `'BEGINNER'`. Explain the compiler error.
2. Delete the `if (lesson)` check. Why does `tsc` reject the call?
3. Write `byLevel(lessons): Record<Level, Lesson[]>`.
4. Why does `parseId` still need its `Number.isNaN` check?

## References
- [TypeScript handbook](https://www.typescriptlang.org/docs/handbook/intro.html)
