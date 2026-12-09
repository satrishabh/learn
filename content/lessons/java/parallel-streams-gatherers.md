**Baseline:** Java 25. The parallel stream parts work the same on Java 21; stream gatherers need Java 24 or later (on
JDK 21 the worked example fails to compile with "cannot find symbol" for `Gatherer` and `Gatherers`).
**Prerequisites:** "Streams: pipelines, laziness and collectors" and "Optional: return types for no result, and where
not to use it".

## What you will learn

- What `parallel()` and `parallelStream()` do, and the rule that parallel must not change a correct pipeline's result.
- When parallel pays off, and the common ways it goes wrong: shared mutable state, ordering, `limit` and small inputs.
- `findAny` against `findFirst`, and `forEach` against `forEachOrdered`.
- Stream gatherers (final since Java 24, JEP 485): `Stream.gather` and the built-in `windowFixed`, `windowSliding`,
  `scan`, `fold` and `mapConcurrent`.
- How to write your own gatherer with `Gatherer.ofSequential`.

Where this shows up: reports and batch jobs over large in-memory data, rolling averages and running totals, and
calling a slow service for many items at once. Interviews ask "is a parallel stream always faster?", "what thread pool
does a parallel stream use?" and "what is the difference between `findFirst` and `findAny`?".

## Parallel streams

The `java.util.stream` package summary says: "All streams operations can execute either in serial or in parallel."
`collection.parallelStream()` and `stream.parallel()` ask for parallel execution, and the runtime splits the source
into parts, processes them on several threads and combines the results. The Java Tutorial puts it the same way: the
runtime "partitions the stream into multiple substreams" and then combines the results.

```mermaid
flowchart LR
    accTitle: How a parallel stream runs
    accDescr: The source is split into parts. Each part runs the same pipeline of filter and map on its own thread. The partial results are combined into one result by the terminal operation.
    S["source: 1..1000"] --> P1["part 1: filter, map"]
    S --> P2["part 2: filter, map"]
    S --> P3["part 3: filter, map"]
    S --> P4["part 4: filter, map"]
    P1 --> C["combine: sum, toList, ..."]
    P2 --> C
    P3 --> C
    P4 --> C
    C --> R["one result"]
```

Two rules from the package summary decide most of what follows:

- **Parallel must not change the answer.** "Except for operations identified as explicitly nondeterministic, such as
  findAny(), whether a stream executes sequentially or in parallel should not change the result of the computation."
  Line 1 of the worked example checks this: the same list and the same sum either way.
- **The whole pipeline has one mode.** "The most recent sequential or parallel mode setting applies to the execution
  of the entire stream pipeline." You cannot make only the `map` step parallel; a `.sequential()` at the end makes
  everything sequential.

### Which threads run it

The JDK documentation does not name the thread pool a parallel stream uses. What you can observe on JDK 25 is that the
work runs on the calling thread plus the workers of the shared `ForkJoinPool.commonPool()`. This program records the
thread names it sees (numbers replaced with `N`):

```java
Set<String> names = ConcurrentHashMap.newKeySet();
long sum = IntStream.range(0, 2_000_000).parallel()
        .peek(n -> names.add(Thread.currentThread().getName().replaceAll("-\\d+$", "-N")))
        .asLongStream().sum();
System.out.println(sum + " computed on threads " + new TreeSet<>(names));
```

```text
1999999000000 computed on threads [ForkJoinPool.commonPool-worker-N, main]
```

The `ForkJoinPool` Javadoc describes the common pool as "appropriate for most applications" and used "by any
ForkJoinTask that is not explicitly submitted to a specified pool". Because it is shared, one parallel stream that
blocks (on a database, a file or a sleep) holds workers that every other parallel stream in the process wants. Keep
blocking work out of parallel streams; `mapConcurrent`, below, is built for it.

### When parallel helps

Parallel has a fixed cost: splitting, handing work to threads and combining results. It pays off when there is a lot of
CPU work per element or a lot of elements. It does not help:

- for small inputs, where the overhead is bigger than the work;
- for blocking I/O, which ties up the shared pool;
- when the pipeline depends on order in an expensive way. The `limit` Javadoc warns that it "can be quite expensive on
  ordered parallel pipelines", because it must return the first n elements in encounter order, not any n.

**Measure, don't guess.** Time the real workload, sequential and parallel, on the machine it runs on, with a warmed-up
JVM. A benchmark harness such as JMH (the OpenJDK microbenchmark harness) does this properly; a single `System.nanoTime()`
around one run does not.

### Shared mutable state

The package summary warns: "Stream pipeline results may be nondeterministic or incorrect if the behavioral parameters
to the stream operations are stateful", and that many computations "can be more safely and efficiently expressed
without side-effects, such as using reduction instead of mutable accumulators". Adding to an `ArrayList` from
`forEach` on a parallel stream is the classic bug: the `forEach` Javadoc says the action may run "in whatever thread
the library chooses" and that if it "accesses shared state, it is responsible for providing the required
synchronization", and `ArrayList` has none. The fix is not a synchronized list; it is to let the stream build the
result:

```java
// wrong: shared mutable state
List<Integer> unsafe = new ArrayList<>();
numbers.parallelStream().map(n -> n * n).forEach(unsafe::add);

// right: the stream collects, in encounter order
List<Integer> squares = numbers.parallelStream().map(n -> n * n).toList();
```

With `numbers` holding 1 to 100,000, three runs on JDK 25 printed these sizes for the two lists. The unsafe list
lost elements, a different number each time:

```text
unsafe size 33239
squares size 100000
unsafe size 36145
squares size 100000
unsafe size 35795
squares size 100000
```

### Order: `findFirst` against `findAny`, `forEach` against `forEachOrdered`

- **`findFirst()`** returns the first match in encounter order, even in parallel (line 2: 7).
- **`findAny()`** is "explicitly nondeterministic; it is free to select any element in the stream. This is to allow
  for maximal performance in parallel operations". Use it when any match will do; line 2 only checks that it found a
  multiple of 7, because which one is not fixed.
- **`forEach`** on a parallel stream "does not guarantee to respect the encounter order of the stream, as doing so
  would sacrifice the benefit of parallelism". **`forEachOrdered`** keeps encounter order (line 3), and gives up some
  of that benefit.

## Stream gatherers (since Java 24)

The built-in intermediate operations (`map`, `filter`, `flatMap`, `distinct`, ...) cannot express everything. "Group
every three elements", "a running total" or "drop an element that repeats the one before it" need state that moves
from one element to the next. Before Java 24 that meant leaving the stream or writing a stateful lambda, which the
rules above forbid.

`Stream.gather(Gatherer)` adds custom intermediate operations. JDK 24's release notes list "Stream Gatherers" (JEP 485)
as final: "Enhance the Stream API to support custom intermediate operations." It was a preview API first, in JDK 22
(JEP 461) and JDK 23 (JEP 473, second preview); on Java 24 and later no `--enable-preview` flag is needed.

### The built-in gatherers

The `Gatherers` class (since 24) provides five:

| Gatherer | What it produces | Worked example |
|---|---|---|
| `windowFixed(n)` | lists of n elements in order; the last may be shorter | line 4: batches of 3 |
| `windowSliding(n)` | overlapping lists of n, each one shifted by one element | line 4: a 3-day moving average; line 7: pairs |
| `scan(initial, f)` | every intermediate result of a running accumulation | line 5: running totals |
| `fold(initial, f)` | one final result of an ordered accumulation | line 5: the total |
| `mapConcurrent(max, f)` | `f` applied to each element, at most `max` at a time | line 6 |

Details from the Javadoc worth knowing:

- Each window is an unmodifiable `List`.
- `windowSliding` on a stream shorter than the window gives a single window with all the elements; on an empty stream
  it gives none.
- `fold` is for reductions that are "intrinsically order-dependent" or where "no combiner-function can be
  implemented", unlike `reduce`, which needs an associative operation.
- `mapConcurrent` runs `f` "using virtual threads" and "preserves the ordering of the stream". It is the tool for slow,
  blocking calls: line 6 does eight 50 ms lookups four at a time, in well under 8 × 50 ms, and the results come out
  in input order.

### Writing your own

The `Gatherer` Javadoc says a gatherer "is specified by four functions": an **initializer** that creates its state, an
**integrator** that takes each element, a **combiner** for parallel use, and a **finisher** that runs at the end of
input. The factory methods let you give only the parts you need. `dropRepeats` in the worked example uses
`Gatherer.ofSequential(initializer, integrator)`:

- The initializer `Last::new` creates a small object holding the last element seen.
- The integrator receives the state, the element and the **downstream**. It pushes the element downstream unless it
  equals the last one, and returns `true` to say "keep sending elements". Returning `false` would stop the stream
  early.
- `Gatherer.Integrator.ofGreedy` marks an integrator that never stops early, which the Javadoc says lets the stream
  skip checking its return value.

A gatherer made with `ofSequential` uses the default combiner, which "identifies that the owning Gatherer must only be
evaluated sequentially". The Javadoc says gatherer operations "can be performed either sequentially, or be
parallelized -- if a combiner function is supplied".

## Common mistakes

- Adding `.parallel()` without measuring, or on a small input.
- Blocking calls (HTTP, JDBC, `Thread.sleep`) inside a parallel stream, which occupy the shared common pool.
- Writing to a shared `ArrayList` or `HashMap` from `forEach` or `map` in a parallel stream.
- Expecting `findAny` to give the same element every run, or `forEach` to keep order in parallel.
- Putting `.parallel()` on one step and expecting only that step to be parallel: the last mode set wins for the whole
  pipeline.
- Copying a stateful lambda for a running total instead of using `Gatherers.scan`.
- Following a preview-era Gatherers tutorial and adding `--enable-preview`: it is not needed on Java 24 and later.

## Worked example

`ParallelAndGatherers.java` checks the parallel rules (lines 1 to 3), uses each built-in gatherer (lines 4 to 6) and a
custom one (line 7). Line 6 prints `true` instead of the elapsed time, so the output is the same on every run.

```java
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.stream.Gatherer;
import java.util.stream.Gatherers;
import java.util.stream.IntStream;

public class ParallelAndGatherers {
    record Course(String title, int minutes) {}

    // A custom gatherer: drop an element when it repeats the one just before it.
    static <T> Gatherer<T, ?, T> dropRepeats() {
        class Last { T value; boolean seen; }
        return Gatherer.ofSequential(
                Last::new,
                Gatherer.Integrator.ofGreedy((last, element, downstream) -> {
                    if (last.seen && last.value.equals(element)) return true;   // skip, keep going
                    last.value = element;
                    last.seen = true;
                    return downstream.push(element);
                }));
    }

    static String slowLookup(int id) {
        try {
            Thread.sleep(50);                       // stands in for a remote call
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
        return "lesson-" + id;
    }

    public static void main(String[] args) {
        // 1 Parallel and sequential give the same result for a correct pipeline.
        List<Integer> sequential = IntStream.rangeClosed(1, 1000).map(n -> n * n).boxed().toList();
        List<Integer> parallel = IntStream.rangeClosed(1, 1000).parallel().map(n -> n * n).boxed().toList();
        System.out.println("1 same list: " + sequential.equals(parallel) + ", same sum: "
                + (IntStream.rangeClosed(1, 1000).sum() == IntStream.rangeClosed(1, 1000).parallel().sum()));

        // 2 findFirst respects encounter order; findAny is free to return any match.
        int first = IntStream.rangeClosed(1, 1000).parallel().filter(n -> n % 7 == 0).findFirst().getAsInt();
        int any = IntStream.rangeClosed(1, 1000).parallel().filter(n -> n % 7 == 0).findAny().getAsInt();
        System.out.println("2 findFirst " + first + ", findAny returned a multiple of 7: " + (any % 7 == 0));

        // 3 forEachOrdered keeps encounter order in parallel; collecting is the safe way to build a list.
        List<Integer> ordered = Collections.synchronizedList(new ArrayList<>());
        IntStream.rangeClosed(1, 1000).parallel().boxed().forEachOrdered(ordered::add);
        System.out.println("3 forEachOrdered kept order: " + ordered.equals(IntStream.rangeClosed(1, 1000).boxed().toList()));

        // 4 Gatherers (Java 24): fixed and sliding windows.
        List<String> lessons = List.of("setup", "types", "control", "strings", "classes", "interfaces", "exceptions");
        System.out.println("4 batches of 3: " + lessons.stream().gather(Gatherers.windowFixed(3)).toList());
        List<Integer> minutes = List.of(20, 40, 30, 0, 50, 10);
        List<Double> movingAverage = minutes.stream()
                .gather(Gatherers.windowSliding(3))
                .map(w -> w.stream().mapToInt(Integer::intValue).average().orElse(0))
                .toList();
        System.out.println("  3-day moving average of " + minutes + ": " + movingAverage);

        // 5 scan gives running totals; fold gives one result.
        System.out.println("5 running total " + minutes.stream().gather(Gatherers.scan(() -> 0, Integer::sum)).toList()
                + ", folded " + minutes.stream().gather(Gatherers.fold(() -> 0, Integer::sum)).toList());

        // 6 mapConcurrent: at most 4 calls at a time on virtual threads, results in encounter order.
        long start = System.nanoTime();
        List<String> titles = IntStream.rangeClosed(1, 8).boxed().gather(Gatherers.mapConcurrent(4, ParallelAndGatherers::slowLookup)).toList();
        long millis = (System.nanoTime() - start) / 1_000_000;
        System.out.println("6 " + titles + "; under 8 x 50 ms: " + (millis < 400));

        // 7 A custom gatherer.
        List<String> clicks = List.of("streams", "streams", "records", "records", "records", "streams", "generics");
        System.out.println("7 " + clicks.stream().gather(dropRepeats()).toList());

        List<Course> courses = List.of(new Course("Streams", 40), new Course("Records", 25), new Course("Generics", 55));
        System.out.println("  pairs " + courses.stream().map(Course::title).gather(Gatherers.windowSliding(2)).toList());
    }
}
```

Output on JDK 25:

```text
1 same list: true, same sum: true
2 findFirst 7, findAny returned a multiple of 7: true
3 forEachOrdered kept order: true
4 batches of 3: [[setup, types, control], [strings, classes, interfaces], [exceptions]]
  3-day moving average of [20, 40, 30, 0, 50, 10]: [30.0, 23.333333333333332, 26.666666666666668, 20.0]
5 running total [20, 60, 90, 90, 140, 150], folded [150]
6 [lesson-1, lesson-2, lesson-3, lesson-4, lesson-5, lesson-6, lesson-7, lesson-8]; under 8 x 50 ms: true
7 [streams, records, streams, generics]
  pairs [[Streams, Records], [Records, Generics]]
```

What to notice:

- **Line 1:** a pipeline with no shared state gives the same list and sum in parallel.
- **Line 2:** `findFirst` is 7 every time; `findAny` is only promised to be some match.
- **Line 4:** `windowFixed(3)` left `exceptions` alone in the last window; six values give four 3-day averages.
- **Line 5:** `scan` emits every running total; `fold` emits only the last one, as a one-element stream.
- **Line 6:** four calls at a time, results still in input order.
- **Line 7:** `streams` appears twice because the repeats were not next to each other; `distinct()` would have dropped
  the second one.

## Practice and self-review

1. Replace `toList()` in line 1 with `forEach` into a plain `ArrayList` on the parallel stream, and run it several
   times. Compare the sizes.
2. Run line 2 with `findAny` on a sequential stream and on a parallel one, a few times each. What changes?
3. Write a gatherer `takeUntilTotal(int limit)` that passes course minutes through until their sum would go over
   `limit`, then stops the stream by returning `false`.
4. The Practice room exercise for this lesson asks you to build weekly study summaries and the longest study streak with
   `windowFixed`, `scan` and `fold`.

Self-review: can you explain why `.parallel()` is not a safe default, and name a case where it helps?

## References

- [java.util.stream package summary (JDK 25): parallelism, stateless behaviors, side effects, ordering](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/stream/package-summary.html)
- [Stream (JDK 25 API): findAny, findFirst, forEachOrdered, limit on ordered parallel pipelines, gather](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/stream/Stream.html)
- [Gatherer (JDK 25 API): the four functions, ofSequential, Integrator.ofGreedy, parallel only with a combiner](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/stream/Gatherer.html)
- [Gatherer.Integrator (JDK 25 API): integrate returns false to stop, ofGreedy](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/stream/Gatherer.Integrator.html)
- [Gatherers (JDK 25 API, since 24): windowFixed, windowSliding, scan, fold, mapConcurrent](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/stream/Gatherers.html)
- [ForkJoinPool (JDK 25 API): the common pool](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/concurrent/ForkJoinPool.html)
- [Collection (JDK 25 API): parallelStream](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Collection.html)
- [JDK 24 release notes: Stream Gatherers, JEP 485 (final)](https://www.oracle.com/java/technologies/javase/24-relnote-issues.html)
- [JDK 23 release notes: Stream Gatherers (Second Preview), JEP 473](https://www.oracle.com/java/technologies/javase/23-relnote-issues.html)
- [JDK 22 release notes: Stream Gatherers (Preview), JEP 461](https://www.oracle.com/java/technologies/javase/22-relnote-issues.html)
- [The Java Tutorials: Parallelism (streams)](https://docs.oracle.com/javase/tutorial/collections/streams/parallelism.html)
- [JEP 485: Stream Gatherers](https://openjdk.org/jeps/485)
- [JMH, the Java Microbenchmark Harness (OpenJDK, GitHub)](https://github.com/openjdk/jmh)
