## Advanced TypeScript types

```ts
// Discriminated unions + exhaustive checks
type Event =
  | { type: 'completed'; lessonId: number }
  | { type: 'enrolled'; topic: string };

function handle(e: Event) {
  switch (e.type) {
    case 'completed': return e.lessonId;
    case 'enrolled': return e.topic;
    default: { const never: never = e; return never; }
  }
}

// Mapped and template literal types
type Getters<T> = { [K in keyof T as `get${Capitalize<string & K>}`]: () => T[K] };

// Infer types from runtime schemas
import { z } from 'zod';
const Lesson = z.object({ title: z.string(), step: z.number().int().positive() });
type Lesson = z.infer<typeof Lesson>;
```

## Next types to learn

Also learn `satisfies`, conditional types and `infer`.