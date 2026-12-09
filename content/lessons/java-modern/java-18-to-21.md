**Baseline:** Java 25; the code also runs on Java 21. **Prerequisites:** "Java 12 to 17: switch expressions, text
blocks, records, sealed classes, instanceof patterns and helpful NPEs" in this topic.

## What you will learn

- What Java 18 to 21 added, and which features finished their preview in Java 21.
- UTF-8 as the default charset, and what it changes when you move code from 17.
- Pattern matching for `switch` and record patterns: exhaustive switches over sealed types, guards with `when`, and
  `case null`.
- Sequenced collections, virtual threads, generational ZGC, and the Java 21 previews that changed or disappeared later.

Java 21 is the LTS release after 17 in Oracle's support roadmap, so a migration from 17 to 21 meets all of this. Virtual
threads and pattern matching for `switch` are among the most asked-about Java features in interviews today.

## Four releases

Java 18 reached General Availability on 22 March 2022, 19 on 20 September 2022, 20 on 21 March 2023 and 21 on
19 September 2023. Java 19 and 20 were mostly previews, which became final in 21:

```mermaid
flowchart LR
  s1["switch patterns: preview 17, 18, 19, 20 (JEPs 406, 420, 427, 433)"] --> s2["final in 21 (JEP 441)"]
  r1["record patterns: preview 19, 20 (JEPs 405, 432)"] --> r2["final in 21 (JEP 440)"]
  v1["virtual threads: preview 19, 20 (JEPs 425, 436)"] --> v2["final in 21 (JEP 444)"]
```

## UTF-8 by default (JEP 400, Java 18)

JEP 400 specified "UTF-8 as the default charset of the standard Java APIs", so `FileReader`, `FileWriter`, `Scanner` and
`String.getBytes()` without a charset behave the same on every operating system and locale (line 1 of the worked
example). Before 18, the default came from the operating system, so a file written on Windows could be read wrongly on
Linux. Running with `-Dfile.encoding=COMPAT` restores "the charset chosen by the algorithm in JDK 17 and earlier",
which helps while you find code that relied on it. Passing a charset explicitly is still the clearest code.

Java 18 also added the Simple Web Server, `jwebserver` (JEP 408), for serving static files during development,
`@snippet` code examples in Javadoc (JEP 413), and deprecated finalization for removal (JEP 421).

## Pattern matching for switch (JEP 441) and record patterns (JEP 440), Java 21

A `switch` can now match on type, and a record pattern takes the record apart in the same step. Over a sealed type the
switch is checked for exhaustiveness, so no `default` is needed, and adding a fourth `Activity` breaks the build until
every switch handles it:

```java
return switch (a) {
    case Reading(Lesson(var slug, var minutes)) when minutes > 30 -> "long read: " + slug;
    case Reading(Lesson(var slug, var minutes)) -> "read: " + slug + " (" + minutes + " min)";
    case Quiz(int q) when q > 3 -> "long quiz";
    case Quiz q -> "short quiz";
    case Project(String name, int days) -> "project " + name + ", " + days + " days";
};
```

- **Guards:** `when` adds a condition to a case. Cases are tried in order, so put the guarded case before the general
  one (line 2).
- **Nested patterns:** `Reading(Lesson(var slug, var minutes))` matches a `Reading` whose `Lesson` component is then
  taken apart too.
- **null:** a `switch` whose selector is `null` and has no `case null` throws `NullPointerException`, as it always did;
  `case null` now handles it inside the switch (line 3).

The lesson "Records, enums and sealed types: modelling data with pattern matching" in the Java topic teaches these
patterns in depth.

## Sequenced collections (JEP 431, Java 21)

Java 21 added `SequencedCollection`, `SequencedSet` and `SequencedMap` for collections with a defined encounter order.
`List`, `Deque`, `LinkedHashSet`, `LinkedHashMap`, `SortedSet` and `SortedMap` now share `getFirst`, `getLast`,
`addFirst`, `addLast`, `removeFirst`, `removeLast` and `reversed`, and maps gain `firstEntry`, `putFirst` and
`reversed`. Before 21, the last element of a `LinkedHashSet` needed a loop. `LinkedHashSet.addFirst` moves an element
that is already present to the front, which makes a "recently viewed" list one call (line 4).

## Virtual threads (JEP 444, Java 21)

A virtual thread is a `Thread` scheduled by the JDK onto a small number of platform (operating system) threads. When it
blocks on I/O or `sleep`, it is unmounted and its carrier thread runs other work, so a server can use one cheap thread
per request again. Line 5 runs 10,000 tasks that each sleep 10 ms: a fixed pool of 100 platform threads needs at least
100 rounds of 10 ms, while virtual threads run them all at once.

```java
try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {   // close() waits for the tasks
    executor.submit(() -> handle(request));
}
```

They help when tasks wait; they do not make CPU-bound work faster. In Java 21 a virtual thread is **pinned** to its
carrier while it runs inside a `synchronized` block or a native method, so blocking there blocks the platform thread
too. JEP 491 removed the `synchronized` case in Java 24. The lesson "Java 21 virtual threads and resource limits" covers
pooling, limits and pinning.

## Generational ZGC (JEP 439, Java 21)

Java 21 added a generational mode to ZGC, chosen with `-XX:+UseZGC -XX:+ZGenerational`. It became ZGC's default mode
in Java 23 (JEP 474), and Java 24 removed the non-generational mode (JEP 490), so on 25 `-XX:+UseZGC` alone gives
generational ZGC.

## Previews in Java 21 that changed later

Java 21 previewed unnamed patterns and variables (JEP 443), unnamed classes and instance main methods (JEP 445), scoped
values (JEP 446) and structured concurrency (JEP 453); the next lesson follows them to their final form. **String
templates** were previewed in 21 (JEP 430) and 22, then withdrawn: JEP 465 records that the feature was removed from
JDK 23. Code that used them with `--enable-preview` does not compile on later releases.

Small Java 21 additions in line 7: `Math.clamp`, `StringBuilder.repeat` and `String.splitWithDelimiters`. Java 19 made
`ExecutorService` `AutoCloseable`.

## Common mistakes

- Relying on the platform charset after upgrading from 17, so text written by an older service reads differently.
- Putting a general `case Quiz q` before a guarded `case Quiz(int q) when q > 3`: the compiler rejects the second as
  dominated.
- Adding `default` to a switch over a sealed type: it compiles, but you lose the check that flags a new subtype.
- Pooling virtual threads, or using them to speed up CPU-bound work.
- Holding a lock with `synchronized` around blocking I/O on Java 21 virtual threads.
- Writing new code with string templates: the preview was withdrawn.

## Worked example

`Java18To21Tour.java` prints the default charset, switches over a sealed activity type with record patterns and guards,
handles `null` in a switch, uses sequenced collections, compares virtual threads with a pool of platform threads, and
calls three small Java 21 methods. Run it with `java Java18To21Tour.java`.

```java
import java.nio.charset.Charset;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;

public class Java18To21Tour {
    record Lesson(String slug, int minutes) {}
    sealed interface Activity permits Reading, Quiz, Project {}
    record Reading(Lesson lesson) implements Activity {}
    record Quiz(int questions) implements Activity {}
    record Project(String name, int days) implements Activity {}

    // Pattern matching for switch and record patterns (Java 21): exhaustive over the sealed type, no default.
    static String describe(Activity a) {
        return switch (a) {
            case Reading(Lesson(var slug, var minutes)) when minutes > 30 -> "long read: " + slug;
            case Reading(Lesson(var slug, var minutes)) -> "read: " + slug + " (" + minutes + " min)";
            case Quiz(int q) when q > 3 -> "long quiz";
            case Quiz q -> "short quiz";
            case Project(String name, int days) -> "project " + name + ", " + days + " days";
        };
    }

    static String kind(Object o) {
        return switch (o) {
            case null -> "null";                       // without this case, switch throws NullPointerException
            case Integer i when i < 0 -> "negative int";
            case Integer i -> "int";
            case String s -> "string of " + s.length();
            default -> o.getClass().getSimpleName();
        };
    }

    static long run(ExecutorService executor, int tasks) throws Exception {
        long start = System.nanoTime();
        try (executor) {                                 // ExecutorService is AutoCloseable since Java 19
            List<Future<?>> futures = new ArrayList<>();
            for (int i = 0; i < tasks; i++)
                futures.add(executor.submit(() -> { Thread.sleep(Duration.ofMillis(10)); return null; }));
            for (Future<?> f : futures) f.get();
        }
        return (System.nanoTime() - start) / 1_000_000;
    }

    public static void main(String[] args) throws Exception {
        // 1 UTF-8 by default (Java 18)
        System.out.println("1 default charset " + Charset.defaultCharset() + ", file.encoding "
                + System.getProperty("file.encoding"));

        // 2 and 3 switch patterns with guards, record patterns, case null
        List<Activity> plan = List.of(new Reading(new Lesson("records", 35)), new Reading(new Lesson("var", 20)),
                new Quiz(5), new Quiz(2), new Project("tracker", 3));
        System.out.println("2 " + plan.stream().map(Java18To21Tour::describe).toList());
        System.out.println("3 " + Arrays.asList(kind(null), kind(-4), kind(7), kind("java"), kind(2.5)));

        // 4 sequenced collections (Java 21)
        List<String> path = List.of("java", "java-dsa", "java-modern", "jvm");
        LinkedHashSet<String> recent = new LinkedHashSet<>(List.of("streams", "records"));
        recent.addFirst("sealed");                       // moves to or adds at the front
        recent.addFirst("streams");
        LinkedHashMap<String, Integer> scores = new LinkedHashMap<>();
        scores.put("asha", 92); scores.put("ben", 88);
        scores.putFirst("chen", 75);
        System.out.println("4 first " + path.getFirst() + ", last " + path.getLast() + ", reversed " + path.reversed()
                + "; recent " + recent + "; scores " + scores + ", first entry " + scores.firstEntry()
                + ", reversed " + scores.reversed());

        // 5 virtual threads (Java 21): 10,000 tasks that each sleep 10 ms
        AtomicInteger virtualSeen = new AtomicInteger();
        try (var ex = Executors.newVirtualThreadPerTaskExecutor()) {
            for (int i = 0; i < 100; i++) ex.submit(() -> { if (Thread.currentThread().isVirtual()) virtualSeen.incrementAndGet(); });
        }
        long virtualMs = run(Executors.newVirtualThreadPerTaskExecutor(), 10_000);
        long poolMs = run(Executors.newFixedThreadPool(100), 10_000);
        System.out.println("5 " + virtualSeen.get() + " of 100 tasks ran on virtual threads; virtual faster than "
                + "100 platform threads: " + (virtualMs < poolMs));
        System.out.printf(Locale.ROOT, "6 10,000 sleeping tasks: %,d ms on virtual threads, %,d ms on 100 platform threads%n",
                virtualMs, poolMs);

        // 7 small Java 21 additions
        StringBuilder bar = new StringBuilder().repeat("#", 4).repeat('-', 6);
        System.out.println("7 clamp " + Math.clamp(130, 0, 100) + ", " + bar + ", "
                + Arrays.toString("a,b;c".splitWithDelimiters("[,;]", 0)));
    }
}
```

Output on JDK 25 (JDK 21 gives the same, apart from the timings on line 6):

```text
1 default charset UTF-8, file.encoding UTF-8
2 [long read: records, read: var (20 min), long quiz, short quiz, project tracker, 3 days]
3 [null, negative int, int, string of 4, Double]
4 first java, last jvm, reversed [jvm, java-modern, java-dsa, java]; recent [streams, sealed, records]; scores {chen=75, asha=92, ben=88}, first entry chen=75, reversed {ben=88, asha=92, chen=75}
5 100 of 100 tasks ran on virtual threads; virtual faster than 100 platform threads: true
6 10,000 sleeping tasks: <varies; 92 ms on virtual threads, 1,062 ms on 100 platform threads on JDK 25 when this was written>
7 clamp 100, ####------, [a, ,, b, ;, c]
```

Line 4: `addFirst("streams")` moved `streams` back to the front, and `putFirst("chen", 75)` put chen before the existing
entries.

## Practice and self-review

1. Add a fourth record to `Activity` and compile: find every switch that now fails, and compare with the Java 17 version
   from the previous lesson, which compiles and fails at run time instead.
2. Move `case Quiz q` above `case Quiz(int q) when q > 3` and read the compiler error.
3. Run line 5 with tasks that do 10 ms of computation instead of sleeping, and compare the two timings.
4. The Practice room exercise for this lesson asks for feedback on learner submissions with an exhaustive switch and
   record patterns, and a newest-first view with `SequencedMap`.

Self-review: which three features became final in Java 21 after previews in 19 and 20, and which Java 21 preview was
later withdrawn?

## References

- [JDK 21 project page (General Availability date)](https://openjdk.org/projects/jdk/21/)
- [JDK 18 project page](https://openjdk.org/projects/jdk/18/)
- [JEP 400: UTF-8 by Default](https://openjdk.org/jeps/400)
- [JEP 441: Pattern Matching for switch](https://openjdk.org/jeps/441)
- [JEP 440: Record Patterns](https://openjdk.org/jeps/440)
- [JEP 431: Sequenced Collections](https://openjdk.org/jeps/431)
- [JEP 444: Virtual Threads](https://openjdk.org/jeps/444)
- [JEP 491: Synchronize Virtual Threads without Pinning](https://openjdk.org/jeps/491)
- [JEP 439: Generational ZGC](https://openjdk.org/jeps/439)
- [JEP 474: ZGC: Generational Mode by Default](https://openjdk.org/jeps/474)
- [JEP 465: String Templates (withdrawn)](https://openjdk.org/jeps/465)
- [JLS 25, 14.11.3: Execution of a switch statement](https://docs.oracle.com/javase/specs/jls/se25/html/jls-14.html#jls-14.11.3)
- [LinkedHashSet (JDK 25 API): addFirst](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/LinkedHashSet.html)
- [Executors (JDK 25 API): newVirtualThreadPerTaskExecutor](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/concurrent/Executors.html)
