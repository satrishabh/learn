**Baseline:** Java 18 (March 2022) to Java 21 LTS (19 September 2023); the example runs on Java 21 with no preview features. **Prerequisites:** the previous lesson. The Java Interviews track, step 9, covers virtual threads in a concurrency round; this lesson covers what changed by version, and the questions around it.

Java 21 is the LTS that most "modern Java" questions are about. Its headline features had been previews for two to four releases, so interviewers check both what they do and that you know they're final in 21.

## What changed between 17 and 21

| Release | Feature | JEP |
|---|---|---|
| 18 | UTF-8 by default | 400 |
| 18 | Simple web server (`jwebserver`) | 408 |
| 18 | `@snippet` code in Javadoc | 413 |
| 18 | Core reflection reimplemented with method handles | 416 |
| 18 | Finalization deprecated for removal | 421 |
| 19, 20 | Previews: virtual threads, record patterns, pattern matching for `switch`; incubator: structured concurrency | 425, 405, 427; 428 |
| 21 | **Virtual threads** | 444 |
| 21 | **Record patterns** | 440 |
| 21 | **Pattern matching for `switch`** | 441 |
| 21 | **Sequenced collections** | 431 |
| 21 | Generational ZGC (opt-in with `-XX:+ZGenerational`) | 439 |
| 21 | Warnings when agents are loaded into a running JVM | 451 |
| 21 | Key encapsulation mechanism API | 452 |

Previews in 21, not final: string templates (430; previewed again in 22, then dropped from 23 when JEP 465 was withdrawn), unnamed patterns and variables (443, final in 22), unnamed classes and instance main methods (445, final in 25 as compact source files), scoped values (446, final in 25) and structured concurrency (453, still a preview from 22 through 27; JEP 543 makes it final in 28, due March 2027). Small APIs: `Math.clamp`, `StringBuilder.repeat`, `Character.isEmoji` (21).

## Pattern matching for `switch` and record patterns

- A `switch` can match on **type patterns** (`case Integer i`), **record patterns** that take a record apart (`case Circle(Point(var x, var y), int r)`) and **guards** (`when r == 0`).
- **Exhaustiveness:** a switch over a sealed type needs no `default` if every permitted subtype is covered. Add a subtype and the switch stops compiling.
- **Dominance:** a case that can never match because an earlier one catches everything it would is a compile error. Put guarded and more specific cases first.
- **`null`:** a pattern `switch` throws `NullPointerException` on `null` unless it has `case null`.
- Record patterns nest, and `var` infers component types.

## Sequenced collections

Before 21, "get the last element" meant `list.get(list.size() - 1)`, `deque.getLast()`, `sortedSet.last()` or iterating a `LinkedHashSet`. JEP 431 adds `SequencedCollection`, `SequencedSet` and `SequencedMap` with one vocabulary: `getFirst`, `getLast`, `addFirst`, `addLast`, `removeFirst`, `removeLast` and `reversed()`, plus `firstEntry`, `lastEntry`, `putFirst` and `putLast` on maps. `reversed()` returns a **view**, not a copy.

## Virtual threads, by version

- **19 and 20:** previews (JEPs 425 and 436).
- **21:** final (JEP 444). In 21, a virtual thread that blocks inside a `synchronized` block **pins** its carrier platform thread, so libraries switched hot paths to `ReentrantLock`.
- **24:** JEP 491 removed pinning for `synchronized`. Pinning remains in rarer cases, such as native frames on the stack.

The JEP's own rules: create one virtual thread per task, never pool them, and limit access to scarce resources with a `Semaphore` rather than a small pool.

## Starter questions

**Q: What is a virtual thread?**
A `Thread` scheduled by the JVM, not the operating system (Java 21, JEP 444). When it blocks on I/O, the JVM unmounts it from its carrier platform thread, which then runs another virtual thread. Millions can exist, so thread-per-request code scales without callbacks.

**Q: What does "UTF-8 by default" mean?**
Since Java 18 (JEP 400), `Charset.defaultCharset()` is UTF-8 on every operating system, so `FileReader`, `new String(bytes)` and similar APIs no longer depend on the machine's locale. Console output is the exception: `System.out` uses the console's encoding.

**Q: What are sequenced collections?**
Interfaces added in Java 21 that give every collection with a defined order the same methods for its first and last elements and a reversed view. `List`, `Deque`, `LinkedHashSet`, `SortedSet` and `LinkedHashMap` all implement them.

**Q: What is a record pattern?**
A pattern that matches a record and binds its components in one step, such as `case Rect(Point(int x1, int y1), Point(int x2, int y2))`. It became final in Java 21 (JEP 440).

## Beginner questions

**Q: How do you create virtual threads?**
`Executors.newVirtualThreadPerTaskExecutor()` in a `try`-with-resources block, so `close()` waits for the tasks. Or `Thread.ofVirtual().start(runnable)` and `Thread.startVirtualThread(runnable)`. In Spring Boot on Java 21 or later, one property turns them on: `spring.threads.virtual.enabled=true`.

**Q: What happens when a pattern `switch` gets `null`?**
It throws `NullPointerException`, as switches always have, unless you add `case null`. `case null` can share a label with `default`: `case null, default -> ...`.

**Q: What does `list.reversed()` return, and is it safe to modify the list afterwards?**
A live view in reverse order, not a copy. Changes to the list show through the view, as the example shows. For a snapshot, copy it: `new ArrayList<>(list.reversed())`.

**Q: What is `jwebserver`?**
A minimal static file server in the JDK (Java 18, JEP 408). It serves one directory over HTTP/1.1, only `GET` and `HEAD`, on the loopback address and port 8000 by default, with no HTTPS. It's for testing and teaching, not production.

## Intermediate questions

**Q: When do virtual threads not help?**
CPU-bound work: there are still only as many carriers as cores. Work that's limited by a downstream resource: 10,000 virtual threads still share a pool of 20 database connections. And code that holds a carrier: in 21, blocking inside `synchronized`, or long native calls. Also review `ThreadLocal` caches, because the JEP warns that caching an expensive object per thread becomes one per task.

**Q: Why might a pattern `switch` refuse to compile after someone adds a subtype?**
Because a switch over a sealed hierarchy with no `default` must be exhaustive. That's the point: every place that handles the hierarchy is flagged. A `default` branch would hide the new subtype, so leave it out on sealed types.

**Q: How do you turn on generational ZGC, and did that change later?**
In 21, `-XX:+UseZGC -XX:+ZGenerational` (JEP 439); `-XX:+UseZGC` alone still selected the old mode. Java 23 made generational the default (JEP 474), and Java 24 removed the non-generational mode (JEP 490). That's a good example of why an answer needs a version.

**Q: What does deprecating finalization mean for your code?**
`finalize()` is deprecated for removal (JEP 421) because it runs at unpredictable times, maybe never, and can resurrect objects. Use `try`-with-resources for deterministic clean-up and `java.lang.ref.Cleaner` as a safety net. You can test an application without finalization using `--finalization=disabled`.

## Final-round questions

**Q: You're moving a Spring service from a 200-thread Tomcat pool to virtual threads on Java 21. What do you check?**
That the database pool, HTTP client limits and rate limits now become the real bottleneck, because requests are no longer queued at the thread pool, so set timeouts and bulkheads with a `Semaphore`. Pinning: on 21, find `synchronized` blocks that do I/O, using the `jdk.VirtualThreadPinned` JFR event, or upgrade to 24 or later, where `synchronized` no longer pins. `ThreadLocal`-based caches. Then load-test and compare latency and memory, not just throughput.

**Q: Model a document AST with sealed types and write a renderer. Why is this better than the Visitor pattern?**
Each node is a record implementing a sealed `Node`, and the renderer is a recursive switch with record patterns. Adding an operation is one new method, without touching the node classes. Adding a node type breaks every non-exhaustive switch at compile time, which gives the same safety as a visitor's abstract method without the double dispatch boilerplate.

**Q: Your team still runs Java 17. Make the case for 21 in two minutes.**
Virtual threads remove most of the reason for reactive code in I/O-bound services. Pattern matching for `switch`, record patterns and sealed types turn type checks into compiler-checked code. Generational ZGC lowers pause times for large heaps. The upgrade from 17 is small compared with 8 to 11, and Spring Boot supports 21 fully. Then say what you'd measure in a pilot: latency, memory and pinning events.

## Worked example

Save as `Java21Features.java`.

```java
import java.nio.charset.Charset;
import java.time.Duration;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.IntStream;

public class Java21Features {
    sealed interface Shape permits Circle, Rect, Group {}
    record Point(int x, int y) {}
    record Circle(Point centre, int radius) implements Shape {}
    record Rect(Point topLeft, Point bottomRight) implements Shape {}
    record Group(List<Shape> members) implements Shape {}

    static String describe(Shape shape) {
        return switch (shape) {                                   // exhaustive: no default needed
            case Circle(Point(var x, var y), int r) when r == 0 -> "dot at " + x + "," + y;
            case Circle(Point c, int r) -> "circle r=" + r + " at " + c;
            case Rect(Point(int x1, int y1), Point(int x2, int y2)) -> "rect " + (x2 - x1) * (y2 - y1);
            case Group(List<Shape> members) when members.isEmpty() -> "empty group";
            case Group g -> "group of " + g.members().size();
        };
    }

    static String classify(Object o) {
        return switch (o) {
            case null -> "null";                                  // without this case, switch throws NPE
            case Integer i when i > 100 -> "big int";
            case Integer i -> "int " + i;
            case String s -> "string of " + s.length();
            default -> o.getClass().getSimpleName();
        };
    }

    public static void main(String[] args) throws Exception {
        List<Shape> shapes = List.of(new Circle(new Point(1, 2), 0), new Circle(new Point(0, 0), 5),
                new Rect(new Point(0, 0), new Point(3, 4)), new Group(List.of()),
                new Group(List.of(new Circle(new Point(0, 0), 1))));
        shapes.forEach(s -> System.out.println(describe(s)));
        System.out.println(classify(null) + ", " + classify(500) + ", " + classify(7) + ", "
                + classify("hey") + ", " + classify(2.5));

        // Sequenced collections: one API for "first" and "last".
        List<String> steps = new ArrayList<>(List.of("build", "test", "deploy"));
        var lru = new LinkedHashMap<String, Integer>();
        lru.put("a", 1); lru.put("b", 2); lru.putFirst("z", 0);
        System.out.println(steps.getFirst() + " " + steps.getLast() + " " + steps.reversed() + " "
                + lru + " " + lru.lastEntry() + " " + new TreeSet<>(Set.of(3, 1, 2)).reversed());

        // Virtual threads: 10,000 blocking tasks without 10,000 platform threads.
        var done = new AtomicInteger();
        var virtualCount = new AtomicInteger();
        try (ExecutorService executor = Executors.newVirtualThreadPerTaskExecutor()) {
            IntStream.range(0, 10_000).forEach(i -> executor.submit(() -> {
                if (Thread.currentThread().isVirtual()) virtualCount.incrementAndGet();
                Thread.sleep(Duration.ofMillis(10));              // blocking parks the virtual thread
                return done.incrementAndGet();
            }));
        }                                                         // close() waits for every task
        System.out.println(done.get() + " tasks, " + virtualCount.get() + " on virtual threads");

        System.out.println(Charset.defaultCharset());            // Java 18: UTF-8 by default
    }
}
```

Run `java Java21Features.java`. Expected output:

```text
dot at 1,2
circle r=5 at Point[x=0, y=0]
rect 12
empty group
group of 1
null, big int, int 7, string of 3, Double
build deploy [deploy, test, build] {z=0, a=1, b=2} b=2 [3, 2, 1]
10000 tasks, 10000 on virtual threads
UTF-8
```

Swap the two `Circle` cases and the file no longer compiles: the unguarded `Circle` case would dominate the guarded one. Each sleeping virtual thread releases its carrier, so 10,000 concurrent 10 ms sleeps don't need 10,000 platform threads.

## Practise it

**Practice:** Write a program that makes 1,000 calls to a fake service which sleeps 50 ms, first on `Executors.newFixedThreadPool(20)` and then on virtual threads, and time both. Then add a `Semaphore(20)` to the virtual-thread version to model a 20-connection database pool, and explain the three timings aloud.

## References
- [JEP 444: Virtual Threads](https://openjdk.org/jeps/444)
- [JEP 441: Pattern Matching for switch](https://openjdk.org/jeps/441)
- [JEP 431: Sequenced Collections](https://openjdk.org/jeps/431)
- [JEP 400: UTF-8 by Default](https://openjdk.org/jeps/400)
- [JEP 491: Synchronize Virtual Threads without Pinning](https://openjdk.org/jeps/491)
