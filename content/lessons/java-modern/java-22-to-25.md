**Baseline:** Java 25. Unlike the earlier lessons in this topic, the code here needs Java 25: on Java 21 the worked
example stops at its first line, because `import module` is not valid there. **Prerequisites:** "Java 18 to 21: UTF-8
by default, pattern matching for switch, record patterns, sequenced collections and virtual threads" in this topic.

## What you will learn

- What Java 22 to 25 made final, and in which release each feature finished its preview.
- Unnamed variables and patterns, the Foreign Function and Memory API, stream gatherers and Markdown doc comments.
- The Java 25 language changes: compact source files and instance `main` methods, module imports and flexible
  constructor bodies.
- Scoped values, compact object headers, and which features are still in preview in Java 25.

Java 25 is the LTS release after 21 in Oracle's support roadmap, and it is the baseline for every lesson on Learn. A move
from 21 to 25 meets all of this.

## Four releases

Java 22 reached General Availability on 19 March 2024, 23 on 17 September 2024, 24 on 18 March 2025 and 25 on
16 September 2025. Most features in this lesson were previewed several times first:

```mermaid
flowchart LR
  u["unnamed variables and patterns: preview 21 (JEP 443)"] --> u2["final in 22 (JEP 456)"]
  g["stream gatherers: preview 22, 23 (JEPs 461, 473)"] --> g2["final in 24 (JEP 485)"]
  c["instance main methods: preview 21 to 24 (JEPs 445, 463, 477, 495)"] --> c2["final in 25 (JEP 512)"]
  m["module imports: preview 23, 24 (JEPs 476, 494)"] --> m2["final in 25 (JEP 511)"]
  f["flexible constructor bodies: preview 22 to 24 (JEPs 447, 482, 492)"] --> f2["final in 25 (JEP 513)"]
  s["scoped values: preview 21 to 24 (JEPs 446, 464, 481, 487)"] --> s2["final in 25 (JEP 506)"]
```

## Unnamed variables and patterns (JEP 456, Java 22)

`_` marks a variable or pattern component you must declare but never use: a loop variable you only count, an exception
you do not read, or a record component you do not need in a pattern (line 1 of the worked example):

```java
for (var _ : plan) count++;
try { Integer.parseInt(s); } catch (NumberFormatException _) { bad++; }
case Reading(var slug, _) -> "read " + slug;
```

It tells readers and tools that the value is ignored on purpose.

## The Foreign Function and Memory API (JEP 454, Java 22)

`java.lang.foreign` lets Java code use memory outside the heap and call native libraries without JNI. An `Arena`
controls the lifetime of the memory it allocates: closing it frees every segment at once, and a segment used after
that throws `IllegalStateException` instead of reading freed memory (line 3). Calling native functions goes through
`Linker`, whose downcall methods are **restricted**: without `--enable-native-access`, the JVM writes a warning to
standard error the first time a module uses one. JEP 472 (Java 24) began issuing the same kind of warning for JNI.

## Stream gatherers (JEP 485, Java 24)

`Stream.gather` takes a `Gatherer`, a custom intermediate operation, in the way `collect` takes a custom terminal
operation. `Gatherers` provides `windowFixed`, `windowSliding`, `scan`, `fold` and `mapConcurrent` (line 2). Before 24,
fixed-size windows or running totals needed a loop or a collector that broke laziness. A gatherer of your own is built
with `Gatherer.ofSequential` or `Gatherer.of` from an initial state and an integrator.

## Markdown documentation comments (JEP 467, Java 23)

Doc comments can be written in Markdown with `///` on each line instead of HTML inside `/** */`. The `Lesson` class in
the worked example has one.

## Compact source files and instance main methods (JEP 512, Java 25)

A source file can now hold just methods and fields; the compiler wraps them in a class. `main` can be an instance
method with no parameters, and the new `java.lang.IO` class has `print`, `println` and `readln`:

```java
void main() {
    String learner = IO.readln("Your name? ");
    IO.println("Welcome to Learn, " + learner);
}
```

Saved as `Hello.java`, `java Hello.java` runs it. It is meant for first programs and small scripts; the same code grows
into a normal class when it needs to.

## Module import declarations (JEP 511, Java 25)

`import module java.base;` imports every package that the module exports, so the worked example needs no other import.
The code importing does not have to be in a module itself. If two imported modules export a class with the same simple
name, import that class by its own name as well.

## Flexible constructor bodies (JEP 513, Java 25)

A constructor can run statements before `super(...)` or `this(...)`, as long as they do not use the object being built;
they can check arguments and assign the class's own fields (line 4). Before 25, validating an argument before calling
the superclass constructor needed a static helper method.

## Scoped values (JEP 506, Java 25)

A `ScopedValue` shares an immutable value with the methods a call runs, and with child threads in structured
concurrency, for a bounded scope. `ScopedValue.where(LEARNER, "asha").call(...)` binds it for that call only; outside,
`isBound()` is false (line 5). Unlike a `ThreadLocal`, it cannot be changed by callees and does not outlive the scope.

## Compact object headers (JEP 519, Java 25)

Every object starts with a header the JVM uses. JEP 450 (Java 24) made a smaller header available as an experimental
feature; JEP 519 made it a product feature in 25, turned on with `-XX:+UseCompactObjectHeaders`. JEP 519 lists making it
the default as a non-goal, and `java -XX:+PrintFlagsFinal` on JDK 25 shows `UseCompactObjectHeaders = false`.

## The rest, and what is still in preview

- **Java 22:** multi-file source programs (JEP 458), so `java Main.java` also compiles the other source files it uses.
- **Java 24:** the Class-File API (JEP 484), ahead-of-time class loading and linking (JEP 483), the Security Manager
  permanently disabled (JEP 486), virtual threads no longer pinned by `synchronized` (JEP 491), and non-generational
  ZGC removed (JEP 490).
- **Still preview in 25:** structured concurrency (JEP 505, fifth preview), primitive types in patterns, `instanceof`
  and `switch` (JEP 507, third preview) and stable values (JEP 502). They need `--enable-preview` and can change.

## Common mistakes

- Expecting code written for 25 to compile on 21: module imports, flexible constructors, scoped values and gatherers are
  not final there.
- Using `_` for a value that is read later: it cannot be read at all.
- Calling native functions through the FFM API without `--enable-native-access` in production, and ignoring the warning.
- Reading a scoped value outside its scope: `get()` throws if it is not bound.
- Turning on compact object headers without measuring, or describing them as the default.
- Using a preview feature such as structured concurrency in code that must build on the next release unchanged.

## Worked example

`Java22To25Tour.java` uses an unnamed variable, an unnamed exception, unnamed pattern components, three gatherers,
off-heap memory in an arena, a constructor that validates before `super`, and a scoped value. It needs Java 25. Run it
with `java Java22To25Tour.java`.

```java
import module java.base;                         // Java 25 (JEP 511): every package java.base exports

public class Java22To25Tour {
    sealed interface Activity permits Reading, Quiz {}
    record Reading(String slug, int minutes) implements Activity {}
    record Quiz(String slug, int questions) implements Activity {}

    static class Named {
        final String name;
        Named(String name) { this.name = name; }
    }

    /// A lesson with a positive length.
    ///
    /// Markdown documentation comment (Java 23, JEP 467): `///` lines, written in Markdown.
    static class Lesson extends Named {
        final int minutes;
        Lesson(String slug, int minutes) {
            if (minutes <= 0) throw new IllegalArgumentException("minutes must be positive: " + minutes);
            this.minutes = minutes;              // Java 25 (JEP 513): statements before super(...)
            super(slug);
        }
    }

    static final ScopedValue<String> LEARNER = ScopedValue.newInstance();   // Java 25 (JEP 506)

    static String greet() {
        return LEARNER.isBound() ? "hello " + LEARNER.get() : "hello, whoever you are";
    }

    public static void main(String[] args) {
        // 1 unnamed variables and patterns (Java 22, JEP 456)
        List<Activity> plan = List.of(new Reading("records", 35), new Quiz("records", 5), new Reading("gatherers", 25));
        int count = 0;
        for (var _ : plan) count++;
        int bad = 0;
        for (String s : List.of("12", "x", "7", "")) {
            try { Integer.parseInt(s); } catch (NumberFormatException _) { bad++; }
        }
        List<String> kinds = plan.stream().map(a -> switch (a) {
            case Reading(var slug, _) -> "read " + slug;
            case Quiz(_, int q) -> q + " questions";
        }).toList();
        System.out.println("1 " + count + " activities, " + bad + " bad numbers, " + kinds);

        // 2 stream gatherers (Java 24, JEP 485)
        List<Integer> minutes = List.of(35, 30, 45, 20, 25, 40, 15);
        System.out.println("2 windows of 3 " + minutes.stream().gather(Gatherers.windowFixed(3)).toList()
                + "; running total " + minutes.stream().gather(Gatherers.scan(() -> 0, Integer::sum)).toList()
                + "; pairs " + minutes.stream().limit(4).gather(Gatherers.windowSliding(2)).toList());

        // 3 foreign memory (Java 22, JEP 454): off-heap memory freed when the arena closes
        MemorySegment kept;
        try (Arena arena = Arena.ofConfined()) {
            MemorySegment scores = arena.allocate(ValueLayout.JAVA_INT, 4);
            for (int i = 0; i < 4; i++) scores.setAtIndex(ValueLayout.JAVA_INT, i, (i + 1) * 20);
            int sum = 0;
            for (int i = 0; i < 4; i++) sum += scores.getAtIndex(ValueLayout.JAVA_INT, i);
            System.out.print("3 " + scores.byteSize() + " bytes off-heap, sum " + sum);
            kept = scores;
        }
        try {
            kept.getAtIndex(ValueLayout.JAVA_INT, 0);
        } catch (IllegalStateException e) {
            System.out.println("; after close: " + e.getClass().getSimpleName());
        }

        // 4 flexible constructor bodies (Java 25, JEP 513)
        Lesson ok = new Lesson("gatherers", 25);
        String rejected;
        try { new Lesson("empty", 0); rejected = "none"; } catch (IllegalArgumentException e) { rejected = e.getMessage(); }
        System.out.println("4 " + ok.name + " " + ok.minutes + " min; " + rejected);

        // 5 scoped values (Java 25, JEP 506)
        String inside = ScopedValue.where(LEARNER, "asha").call(Java22To25Tour::greet);
        System.out.println("5 inside: " + inside + "; outside: " + greet());
    }
}
```

Output on JDK 25:

```text
1 3 activities, 2 bad numbers, [read records, 5 questions, read gatherers]
2 windows of 3 [[35, 30, 45], [20, 25, 40], [15]]; running total [35, 65, 110, 130, 155, 195, 210]; pairs [[35, 30], [30, 45], [45, 20]]
3 16 bytes off-heap, sum 200; after close: IllegalStateException
4 gatherers 25 min; minutes must be positive: 0
5 inside: hello asha; outside: hello, whoever you are
```

Line 3: four `int` values take 16 bytes, and 20 + 40 + 60 + 80 = 200. On JDK 21, `javac` stops at line 1 with
"'.' expected", because `import module` does not exist there.

## Practice and self-review

1. Replace `import module java.base;` with the ordinary imports the file needs, and count them.
2. Write a gatherer with `Gatherer.ofSequential` that emits only the scores higher than every score before them.
3. Move `this.minutes = minutes;` after `super(slug)` and back, and explain why both compile in 25.
4. The Practice room exercise for this lesson asks for weekly study totals with `Gatherers.windowFixed` and the
   longest study streak with a gatherer of your own.

Self-review: name the release and JEP that made each of these final: unnamed variables, gatherers, module imports,
scoped values.

## References

- [JDK 25 project page (General Availability date)](https://openjdk.org/projects/jdk/25/)
- [JDK 22 project page](https://openjdk.org/projects/jdk/22/)
- [JEP 456: Unnamed Variables and Patterns](https://openjdk.org/jeps/456)
- [JEP 454: Foreign Function and Memory API](https://openjdk.org/jeps/454)
- [JEP 485: Stream Gatherers](https://openjdk.org/jeps/485)
- [JEP 467: Markdown Documentation Comments](https://openjdk.org/jeps/467)
- [JEP 512: Compact Source Files and Instance Main Methods](https://openjdk.org/jeps/512)
- [JEP 511: Module Import Declarations](https://openjdk.org/jeps/511)
- [JEP 513: Flexible Constructor Bodies](https://openjdk.org/jeps/513)
- [JEP 506: Scoped Values](https://openjdk.org/jeps/506)
- [JEP 519: Compact Object Headers](https://openjdk.org/jeps/519)
- [JEP 505: Structured Concurrency (Fifth Preview)](https://openjdk.org/jeps/505)
- [Gatherers (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/stream/Gatherers.html)
- [Arena (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/foreign/Arena.html)
- [ScopedValue (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/ScopedValue.html)
