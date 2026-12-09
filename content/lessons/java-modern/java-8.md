**Baseline:** Java 25; the code also runs on Java 21. Java 8 itself reached General Availability on 18 March 2014.
**Prerequisites:** "Lambdas and functional interfaces: method references, java.util.function and composition" in the
Java topic.

## What you will learn

- What Java 8 added, feature by feature, with the JEP that added it.
- How the same task looks in Java 7 style and in Java 8 style, so that you can read and modernise older code.
- The language rules Java 8 introduced: effectively final captures, and what happens when two interfaces supply the
  same default method.
- The smaller Java 8 changes that still matter: `java.time`, `Optional`, new `Map` methods, `Base64`, `String.join`,
  `CompletableFuture`, and the removal of the permanent generation.

This topic walks through Java one release at a time. Each lesson lists a release's main changes, shows code before
and after, and points to the lesson that teaches each feature in depth. Java 8 matters at work because a great deal of
production code was written in its style, and "what changed in Java 8" is one of the most common Java interview
questions.

```mermaid
flowchart LR
  j8["Java 8 (March 2014)"]
  j8 --> lang["Language: lambdas, method references, default methods, type annotations, repeating annotations"]
  j8 --> lib["Libraries: streams, java.util.function, java.time, Optional, Base64, CompletableFuture"]
  j8 --> jvm["JVM and tools: permanent generation removed, Nashorn added (removed in 15)"]
```

## Lambdas and method references (JEP 126)

JEP 126 added "lambda expressions (closures) and supporting features, including method references, enhanced type
inference, and virtual extension methods". A lambda implements an interface with one abstract method, which replaces
most anonymous classes:

```java
Collections.sort(old, new Comparator<Learner>() {                  // Java 7
    @Override public int compare(Learner a, Learner b) {
        if (a.score() != b.score()) return Integer.compare(b.score(), a.score());
        return a.name().compareTo(b.name());
    }
});
modern.sort(Comparator.comparingInt(Learner::score).reversed().thenComparing(Learner::name));   // Java 8
```

Both give the same order (line 1 of the worked example). `java.util.function` (since 1.8) holds the standard
functional interfaces, such as `Function`, `Predicate`, `Supplier` and `Consumer`. A lambda can use a local variable
from the enclosing method only if it is "final or effectively final" (JLS 15.27.2): assigned once and never changed.

## Default methods

Before Java 8, adding a method to a published interface broke every class that implemented it. A **default method**
has a body in the interface, so implementations written earlier keep compiling and inherit it. That is how Java 8
added `forEach` to `Iterable`, `removeIf` to `Collection` and `sort` to `List`.

If a class inherits the same default method from two interfaces, the JLS makes it "a compile-time error" (8.4.8.4), and
javac reports that the two types "are incompatible". The class must override the method, and it can call one of the
defaults by name with `Badge.super.label()` (line 4).

## Streams and new collection methods (JEP 107 and JEP 109)

JEP 107 added "bulk data operations" to collections, "commonly referenced as filter/map/reduce for Java": the
`java.util.stream` package. A loop that filters, transforms and sorts becomes one pipeline (line 2):

```java
learners.stream().filter(l -> l.score() >= 85).map(l -> l.name().toUpperCase(Locale.ROOT))
        .sorted().collect(Collectors.toList());
```

JEP 109 used lambdas across the core libraries. `Map` gained `getOrDefault`, `merge`, `computeIfAbsent` and `forEach`
(all since 1.8), so counting no longer needs a get, a null check and a put. Line 3 counts learners per track three
ways: the Java 7 loop, `merge(track, 1, Integer::sum)` and `Collectors.groupingBy(..., Collectors.counting())`.

`Collectors.toList()` gives "no guarantees on the type, mutability, serializability, or thread-safety" of the list.
`Stream.toList()`, added much later in Java 16, returns an unmodifiable list.

## Optional

`Optional` (since 1.8) is a container that holds one value or none. Stream operations such as `findFirst` and `max`
return one, so "no result" is visible in the type instead of being a `null` (line 5). Use `map` and `orElse` rather than
`isPresent` followed by `get`.

## java.time (JEP 150)

JEP 150 defined "a new date, time, and calendar API": `LocalDate`, `ZonedDateTime`, `Instant`, `Duration` and more,
all immutable. The old `Calendar` numbers months from 0 ("JANUARY which is 0"), so `set(2026, 3, 20)` means April;
`LocalDate.of(2026, 3, 20)` means March. Time zones are explicit: from 09:00 on 28 March 2026 to 09:00 the next day in
London is 23 hours, because the clocks go forward that night (line 6).

## The rest of the release

- **Base64** (JEP 135): `java.util.Base64` encodes and decodes without third-party libraries (line 7). `String.join` is
  also new in 1.8.
- **Concurrency** (JEP 155): `CompletableFuture`, `LongAdder` and `StampedLock` (all since 1.8), plus additions to
  `ConcurrentHashMap` and `ForkJoinPool`.
- **Parallel array sorting** (JEP 103): `Arrays.parallelSort`.
- **The permanent generation removed** (JEP 122), "and thus the need to tune the size of the permanent generation".
- **`HashMap` collisions** (JEP 180): buckets with many collisions use balanced trees instead of linked lists.
- **Annotations:** on any use of a type (JEP 104), repeated on one element (JEP 120), and method parameter names
  readable through reflection when the code is compiled with `javac -parameters` (JEP 118).
- **Nashorn** (JEP 174), a JavaScript engine, was added in Java 8 and removed in Java 15 by JEP 372.

## Common mistakes

- Changing a local variable that a lambda uses: the code no longer compiles, because the variable is not effectively
  final.
- Using `forEach` with side effects (adding to an outside list) where `collect` would build the result.
- Calling `Optional.get()` without knowing a value is present.
- Mixing `Calendar` month numbers (from 0) with `java.time` month numbers (from 1) during a migration.
- Assuming `Collectors.toList()` returns a mutable `ArrayList`: the documentation does not promise it.
- Leaving two default methods in conflict and expecting the compiler to choose one.

## Worked example

`Java8Tour.java` runs each change side by side with the Java 7 way on Learn data. It uses a record (Java 16) to keep the
example short; everything else is Java 8 API. Run it with `java Java8Tour.java`.

```java
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Calendar;
import java.util.Collections;
import java.util.Comparator;
import java.util.GregorianCalendar;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.TimeZone;
import java.util.TreeMap;
import java.util.stream.Collectors;

public class Java8Tour {
    record Learner(String name, String track, int score) {}   // a record keeps the example short; records are Java 16

    interface Badge {
        String name();
        default String label() { return "[" + name() + "]"; }          // added later without breaking implementers
    }
    interface Shareable {
        default String label() { return "share:" + toString(); }
    }
    static final class Finisher implements Badge, Shareable {
        public String name() { return "finisher"; }
        public String label() { return Badge.super.label(); }          // two defaults: the class must choose
    }

    public static void main(String[] args) {
        List<Learner> learners = List.of(new Learner("dev", "java", 80), new Learner("asha", "java", 92),
                new Learner("ben", "spring", 92), new Learner("chen", "java", 75), new Learner("esi", "spring", 88));

        // 1 sorting: an anonymous class against comparator factories
        List<Learner> old = new ArrayList<>(learners);
        Collections.sort(old, new Comparator<Learner>() {
            @Override public int compare(Learner a, Learner b) {
                if (a.score() != b.score()) return Integer.compare(b.score(), a.score());
                return a.name().compareTo(b.name());
            }
        });
        List<Learner> modern = new ArrayList<>(learners);
        modern.sort(Comparator.comparingInt(Learner::score).reversed().thenComparing(Learner::name));
        System.out.println("1 same order: " + old.equals(modern) + " " + modern.stream().map(Learner::name).collect(Collectors.toList()));

        // 2 filter, map, sort: a loop against a stream
        List<String> loop = new ArrayList<>();
        for (Learner l : learners) if (l.score() >= 85) loop.add(l.name().toUpperCase(Locale.ROOT));
        Collections.sort(loop);
        List<String> stream = learners.stream().filter(l -> l.score() >= 85).map(l -> l.name().toUpperCase(Locale.ROOT))
                .sorted().collect(Collectors.toList());
        System.out.println("2 " + loop + " " + stream);

        // 3 counting per track: get and put against merge and groupingBy
        Map<String, Integer> counts = new TreeMap<>();
        for (Learner l : learners) {
            Integer c = counts.get(l.track());
            counts.put(l.track(), c == null ? 1 : c + 1);
        }
        Map<String, Integer> merged = new TreeMap<>();
        for (Learner l : learners) merged.merge(l.track(), 1, Integer::sum);
        Map<String, Long> grouped = learners.stream()
                .collect(Collectors.groupingBy(Learner::track, TreeMap::new, Collectors.counting()));
        System.out.println("3 " + counts + " " + merged + " " + grouped);

        // 4 default methods, and the rule when two interfaces supply one
        System.out.println("4 " + new Finisher().label());

        // 5 Optional from a stream, instead of a null to check
        Optional<Learner> top = learners.stream().filter(l -> l.track().equals("kotlin")).findFirst();
        System.out.println("5 " + top + ", " + top.map(Learner::name).orElse("nobody yet"));

        // 6 dates: a zero-based Calendar month against java.time
        Calendar cal = new GregorianCalendar(TimeZone.getTimeZone("UTC"));
        cal.clear();
        cal.set(2026, 3, 20);                                           // 3 means April
        LocalDate due = LocalDate.of(2026, 3, 20).plusDays(30);         // 3 means March
        ZoneId london = ZoneId.of("Europe/London");
        Duration day = Duration.between(ZonedDateTime.of(LocalDateTime.of(2026, 3, 28, 9, 0), london),
                ZonedDateTime.of(LocalDateTime.of(2026, 3, 29, 9, 0), london));
        System.out.println("6 Calendar month 3 is month " + (cal.get(Calendar.MONTH) + 1) + "; due " + due
                + "; 09:00 to 09:00 in London across the clock change: " + day);

        // 7 small additions: String.join and Base64
        String token = Base64.getEncoder().encodeToString("asha:java".getBytes(StandardCharsets.UTF_8));
        System.out.println("7 " + String.join(", ", "streams", "lambdas", "java.time") + "; " + token + " -> "
                + new String(Base64.getDecoder().decode(token), StandardCharsets.UTF_8));
    }
}
```

Output on JDK 25 (JDK 21 gives the same):

```text
1 same order: true [asha, ben, esi, dev, chen]
2 [ASHA, BEN, ESI] [ASHA, BEN, ESI]
3 {java=3, spring=2} {java=3, spring=2} {java=3, spring=2}
4 [finisher]
5 Optional.empty, nobody yet
6 Calendar month 3 is month 4; due 2026-04-19; 09:00 to 09:00 in London across the clock change: PT23H
7 streams, lambdas, java.time; YXNoYTpqYXZh -> asha:java
```

Line 6's due date is 30 days after 20 March: 11 days to the end of March and 19 into April.

## Practice and self-review

1. Rewrite line 3's Java 7 loop with `computeIfAbsent` to collect the learner names per track instead of counts.
2. Remove the `label()` override from `Finisher`, compile, and read the error.
3. Change line 6 to 09:00 on 24 October 2026 to 09:00 the next day in London, and explain the result.
4. The Practice room has three exercises for this lesson: a track report with collectors, deadlines with `java.time`,
   and evolving an interface with default methods.

Self-review: name three Java 8 changes outside lambdas and streams, with their JEP numbers.

## References

- [JDK 8 project page (General Availability date)](https://openjdk.org/projects/jdk8/)
- [JDK 8 features (the full JEP list)](https://openjdk.org/projects/jdk8/features)
- [JEP 126: Lambda Expressions and Virtual Extension Methods](https://openjdk.org/jeps/126)
- [JEP 107: Bulk Data Operations for Collections](https://openjdk.org/jeps/107)
- [JEP 150: Date and Time API](https://openjdk.org/jeps/150)
- [JEP 155: Concurrency Updates](https://openjdk.org/jeps/155)
- [JEP 135: Base64 Encoding and Decoding](https://openjdk.org/jeps/135)
- [JEP 122: Remove the Permanent Generation](https://openjdk.org/jeps/122)
- [JEP 372: Remove the Nashorn JavaScript Engine](https://openjdk.org/jeps/372)
- [JLS 25, 8.4.8.4: Inheriting methods with override-equivalent signatures](https://docs.oracle.com/javase/specs/jls/se25/html/jls-8.html#jls-8.4.8.4)
- [JLS 25, 15.27.2: Lambda body (effectively final)](https://docs.oracle.com/javase/specs/jls/se25/html/jls-15.html#jls-15.27.2)
- [Collectors (JDK 25 API): toList and groupingBy](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/stream/Collectors.html)
- [Map (JDK 25 API): getOrDefault, merge, computeIfAbsent](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Map.html)
- [Optional (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Optional.html)
- [Calendar (JDK 25 API): MONTH](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Calendar.html)
- [The javac command (JDK 25): -parameters](https://docs.oracle.com/en/java/javase/25/docs/specs/man/javac.html)
