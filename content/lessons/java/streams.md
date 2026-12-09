**Baseline:** Java 25; everything here behaves the same on Java 21. **Prerequisites:** "Lambdas and functional
interfaces: method references, java.util.function and composition" and "Collections: choosing List, Set, Map and
Deque, equality and immutability".

## What you will learn

- What a stream is, and how it differs from a collection.
- Pipelines: a source, intermediate operations and one terminal operation.
- Laziness: why nothing runs until the terminal operation, and why `findFirst` can stop early.
- The rules: use a stream once, don't change the source, and keep side effects out of lambdas.
- Collectors: `toList`, `groupingBy`, `partitioningBy`, `counting`, `mapping`, `joining`, and `toMap` with a merge
  function.
- Primitive streams (`IntStream` and friends), `flatMap`, and `takeWhile` (since Java 9).

`Optional` comes next, then parallel streams and stream gatherers, in lessons of their own.

Where this shows up: reports, API responses built from database rows, validation of every item in a request, and
almost every interview question that starts "given a list of ...". Interviews ask "what is the difference between
an intermediate and a terminal operation?", "are streams lazy?", "can you reuse a stream?" and "what does `toMap` do
with duplicate keys?".

## Streams are not collections

The `java.util.stream` package summary lists the differences. A stream has **no storage**: it "conveys elements from
a source such as a data structure, an array, a generator function, or an I/O channel". It is **functional**: "an
operation on a stream produces a result, but does not modify its source". Line 1 of the worked example filters a
list and the list still has all six courses.

## Pipelines

```mermaid
flowchart LR
    accTitle: A stream pipeline
    accDescr: A source such as courses.stream() feeds intermediate operations filter, map and sorted, each returning a new stream. A terminal operation such as toList or collect runs the pipeline and produces the result. Nothing runs until the terminal operation starts.
    S["source: courses.stream()"] --> F["filter(...)"]
    F --> M["map(...)"]
    M --> O["sorted()"]
    O --> T["terminal: toList() or collect(...)"]
    T --> R["result: a List, a Map, a number"]
```

- **Intermediate operations** (`filter`, `map`, `flatMap`, `sorted`, `distinct`, `limit`, `takeWhile`) return a new
  stream. The package docs: "They are always lazy".
- **Terminal operations** (`toList`, `collect`, `count`, `sum`, `findFirst`, `anyMatch`, `forEach`) produce a result
  or a side effect and end the pipeline.
- **Stateful operations** "such as distinct and sorted, may incorporate state from previously seen elements". `sorted`
  must see every element before it passes any on.
- **Short-circuiting operations** such as `findFirst`, `anyMatch` and `limit` can finish without reading the whole
  source, even an infinite one.

## Laziness

Elements flow through the pipeline one at a time, and only as far as the terminal operation needs. The package
docs: "filtering, mapping, and summing can be fused into a single pass on the data". Line 2 of the worked example
traces it:

- To find the first paid course, the stream filtered Setup, Types and Streams, and mapped only Streams. Records,
  Generics and Virtual threads were never touched.
- A pipeline with no terminal operation processed 0 elements.

That is also why `Stream.iterate(1, n -> n * 2)` is safe: it is infinite, but `takeWhile(n -> n < 100)` stops it
(line 8). `takeWhile` and `dropWhile` arrived in Java 9.

## The rules

- **Use a stream once.** The `Stream` Javadoc: "A stream should be operated on ... only once", and an implementation
  may throw `IllegalStateException` if it detects reuse. Line 3 shows the message: "stream has already been operated
  upon or closed". Keep the source and call `stream()` again.
- **Don't modify the source while the pipeline runs** (the docs call this non-interference). It applies "to all
  pipelines, not just parallel ones".
- **Keep side effects out of lambdas.** "Side-effects in behavioral parameters to stream operations are, in general,
  discouraged". Don't add to an outside list from `forEach` or `map`; let a collector build the result. (The worked
  example's `trace` list breaks this rule on purpose, only to make laziness visible.)

## Collecting results

`Stream.toList()` (since Java 16) returns an **unmodifiable** list: "calls to any mutator method will always cause
UnsupportedOperationException to be thrown" (line 4). `Collectors.toList()` makes "no guarantees on the type,
mutability, serializability, or thread-safety" of its list, so don't rely on being able to add to it either.

The `Collectors` class builds other shapes:

| You want | Collector | Line 5 result |
|---|---|---|
| a count per group | `groupingBy(Course::level, TreeMap::new, counting())` | `{advanced=1, intermediate=3, starter=2}` |
| a list of something per group | `groupingBy(level, TreeMap::new, mapping(Course::title, toList()))` | titles per level |
| two groups, by a yes/no question | `partitioningBy(Course::free, counting())` | free 3, paid 3 |
| one value per key, combining clashes | `toMap(Course::level, Course::minutes, Integer::sum, TreeMap::new)` | minutes per level |
| one string | `joining(", ", "[", "]")` | `[Setup, Types, ...]` |

Without a map supplier, `groupingBy` gives "no guarantees on the type" of the map, so don't rely on its order.
Pass `TreeMap::new` (or `LinkedHashMap::new`) when the order is part of the result.

**`toMap` and duplicate keys.** The two-argument `toMap` throws when two elements map to the same key: "If the
mapped keys contain duplicates (according to Object.equals(Object)), an IllegalStateException is thrown". Line 5
shows the message, which names the key and both values. If duplicates are possible, pass a merge function
(`Integer::sum`, `(a, b) -> a`, or one that throws your own error) and, if order matters, a map supplier.

## Primitive streams

`mapToInt`, `mapToLong` and `mapToDouble` give `IntStream`, `LongStream` and `DoubleStream`, which avoid boxing and
add `sum`, `average`, `min`, `max` and `summaryStatistics`. `average()` returns an `OptionalDouble`, "or an empty
optional if this stream is empty" (line 6), because the average of nothing is undefined. `summaryStatistics()` gets
count, sum, min, average and max in one pass.

## flatMap

`map` gives one output per element. `flatMap` lets each element produce a stream, and joins them all into one.
Each course has a list of tags; `flatMap(c -> c.tags().stream())` gives one stream of all tags, and
`distinct().sorted()` removes repeats and sorts them (line 7).

## When a loop is better

Streams suit "transform this collection into that result". A plain loop is clearer when you need to stop on a
complex condition, update several variables at once, handle checked exceptions, or debug step by step. Neither is
always faster; measure if it matters.

## Common mistakes

- Forgetting the terminal operation, so nothing runs.
- Reusing a stream stored in a variable.
- Building a result with `forEach` and an outside list instead of a collector.
- Two-argument `toMap` on data with duplicate keys.
- Printing a `groupingBy` result without a map supplier and expecting a stable order.
- Calling `.get()` on the `OptionalDouble` from `average()` without handling the empty case.
- `sorted()` on an infinite stream: it needs every element first, so it never finishes.

## Worked example

`Streams.java` runs a pipeline over six courses, makes laziness visible, breaks the single-use rule, and builds
lists, maps, strings and statistics with collectors and primitive streams.

```java
import java.util.ArrayList;
import java.util.IntSummaryStatistics;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.stream.Collectors;
import java.util.stream.Stream;

public class Streams {
    record Course(String title, String level, int minutes, boolean free, List<String> tags) {}

    public static void main(String[] args) {
        List<Course> courses = List.of(
                new Course("Setup", "starter", 15, true, List.of("jdk", "tools")),
                new Course("Types", "starter", 30, true, List.of("basics")),
                new Course("Streams", "intermediate", 40, false, List.of("collections", "lambdas")),
                new Course("Records", "intermediate", 25, true, List.of("oop", "basics")),
                new Course("Generics", "intermediate", 55, false, List.of("types", "collections")),
                new Course("Virtual threads", "advanced", 50, false, List.of("concurrency")));

        // 1 A pipeline: source, intermediate operations, one terminal operation.
        List<String> shortTitles = courses.stream()
                .filter(c -> c.minutes() <= 30)
                .map(Course::title)
                .sorted()
                .toList();
        System.out.println("1 short courses: " + shortTitles + "; the source still has " + courses.size());

        // 2 Laziness: elements flow one at a time, and findFirst stops early.
        List<String> trace = new ArrayList<>();   // for teaching only: see "Side effects" in the lesson
        String firstPaid = courses.stream()
                .filter(c -> { trace.add("filter " + c.title()); return !c.free(); })
                .map(c -> { trace.add("map " + c.title()); return c.title().toUpperCase(); })
                .findFirst()
                .orElse("none");
        System.out.println("2 first paid: " + firstPaid + "; work done: " + trace);
        trace.clear();
        Stream<String> notRun = courses.stream().map(c -> { trace.add(c.title()); return c.title(); });
        System.out.println("  no terminal operation: " + trace.size() + " elements processed");

        // 3 A stream is used once.
        try {
            notRun.count();
            notRun.count();
        } catch (IllegalStateException e) {
            System.out.println("3 second use: IllegalStateException: " + e.getMessage());
        }

        // 4 Stream.toList() (Java 16) is unmodifiable.
        try {
            shortTitles.add("More");
        } catch (UnsupportedOperationException e) {
            System.out.println("4 toList().add: UnsupportedOperationException");
        }

        // 5 Collectors shape the result.
        Map<String, Long> countByLevel = courses.stream()
                .collect(Collectors.groupingBy(Course::level, TreeMap::new, Collectors.counting()));
        Map<String, List<String>> titlesByLevel = courses.stream()
                .collect(Collectors.groupingBy(Course::level, TreeMap::new, Collectors.mapping(Course::title, Collectors.toList())));
        Map<Boolean, Long> freeOrPaid = courses.stream()
                .collect(Collectors.partitioningBy(Course::free, Collectors.counting()));
        Map<String, Integer> minutesByLevel = courses.stream()
                .collect(Collectors.toMap(Course::level, Course::minutes, Integer::sum, TreeMap::new));
        String catalogue = courses.stream().map(Course::title).collect(Collectors.joining(", ", "[", "]"));
        System.out.println("5 count " + countByLevel + "\n  titles " + titlesByLevel + "\n  free " + freeOrPaid.get(true) + ", paid " + freeOrPaid.get(false)
                + "\n  minutes " + minutesByLevel + "\n  joined " + catalogue);
        try {
            courses.stream().collect(Collectors.toMap(Course::level, Course::title));
        } catch (IllegalStateException e) {
            System.out.println("  toMap without a merge function: IllegalStateException: " + e.getMessage());
        }

        // 6 Primitive streams: no boxing, and numeric terminal operations.
        int total = courses.stream().mapToInt(Course::minutes).sum();
        IntSummaryStatistics stats = courses.stream().mapToInt(Course::minutes).summaryStatistics();
        System.out.println("6 total " + total + ", average " + courses.stream().mapToInt(Course::minutes).average()
                + ", average of none " + courses.stream().filter(c -> c.minutes() > 90).mapToInt(Course::minutes).average()
                + "\n  " + stats);

        // 7 flatMap: one course, many tags.
        List<String> tags = courses.stream().flatMap(c -> c.tags().stream()).distinct().sorted().toList();
        System.out.println("7 tags " + tags);

        // 8 takeWhile (Java 9) on an infinite stream.
        List<Integer> doubling = Stream.iterate(1, n -> n * 2).takeWhile(n -> n < 100).toList();
        System.out.println("8 " + doubling);
    }
}
```

Output on JDK 25 (the same on JDK 21):

```text
1 short courses: [Records, Setup, Types]; the source still has 6
2 first paid: STREAMS; work done: [filter Setup, filter Types, filter Streams, map Streams]
  no terminal operation: 0 elements processed
3 second use: IllegalStateException: stream has already been operated upon or closed
4 toList().add: UnsupportedOperationException
5 count {advanced=1, intermediate=3, starter=2}
  titles {advanced=[Virtual threads], intermediate=[Streams, Records, Generics], starter=[Setup, Types]}
  free 3, paid 3
  minutes {advanced=50, intermediate=120, starter=45}
  joined [Setup, Types, Streams, Records, Generics, Virtual threads]
  toMap without a merge function: IllegalStateException: Duplicate key starter (attempted merging values Setup and Types)
6 total 215, average OptionalDouble[35.833333333333336], average of none OptionalDouble.empty
  IntSummaryStatistics{count=6, sum=215, min=15, average=35.833333, max=55}
7 tags [basics, collections, concurrency, jdk, lambdas, oop, tools, types]
8 [1, 2, 4, 8, 16, 32, 64]
```

What to notice:

- **Line 2:** four steps of work: `findFirst` stopped the pipeline at the first paid course, so three courses
  were never looked at.
- **Line 5:** `counting()` gives `Long` values, the `TreeMap` sorts the levels, and the `toMap` error names the key
  `starter` and both titles.
- **Line 6:** the average of no courses is `OptionalDouble.empty`, not 0 and not an exception.
- **Line 8:** an infinite stream, stopped by `takeWhile`.

## Practice and self-review

1. Count courses per tag with `flatMap` and `groupingBy`.
2. Replace `findFirst` in line 2 with `toList()`. How many trace entries appear now?
3. Find the longest course with `max(Comparator.comparingInt(Course::minutes))`. What type does it return, and why?
4. The Practice room exercise for this lesson asks you to build a weekly study report with collectors.

Self-review: can you explain, without the code, why the stream in line 2 never looked at Records?

## References

- [java.util.stream package summary (JDK 25): streams versus collections, laziness, non-interference, side effects, stateful and short-circuiting operations](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/stream/package-summary.html)
- [Stream (JDK 25 API): single use, toList (since 16), takeWhile (since 9)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/stream/Stream.html)
- [Collectors (JDK 25 API): toList, toMap, groupingBy, partitioningBy, joining](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/stream/Collectors.html)
- [IntStream (JDK 25 API): sum, average, summaryStatistics](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/stream/IntStream.html)
