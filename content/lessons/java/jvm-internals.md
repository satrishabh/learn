**Baseline:** Java 21 on HotSpot (the JVM in OpenJDK builds such as Temurin, and in Oracle JDK).
**Prerequisites:** you can compile and run a Java program, and know what objects and threads are.

## What you will learn
This lesson is the map of the JVM. It covers:
- how bytecode becomes running machine code;
- where memory goes;
- how garbage collection reclaims it;
- which tool answers which question.

The deep-dive lessons that follow take each part further: class loading and JIT, GC mechanics, and the
performance lab.

## From source to running code
1. `javac` compiles `.java` source into **bytecode** in `.class` files. Bytecode is the same on every platform.
2. The JVM **loads** a class the first time it's needed, **links** it (verifies the bytecode, then prepares and
   resolves references), and **initialises** it (runs its static initialisers).
3. Methods start in the **interpreter**. The JVM counts calls and loop iterations. Hot methods are compiled to
   machine code, first by **C1** (fast to compile, lightly optimised) and then by **C2** (slower to compile,
   heavily optimised). This is **tiered compilation**.
4. C2 optimises using what it has seen at run time. It inlines small methods, removes checks it can prove
   unnecessary, and uses **escape analysis** to avoid allocating objects that never leave a method. If an
   assumption stops being true (for example, a second implementation of an interface appears), the JVM
   **deoptimises** that code back to the interpreter, and may compile it again later.

That's why a Java service is slower for its first requests (**warm-up**), and why timing a loop with
`System.nanoTime()` misleads. Use **JMH** for micro-benchmarks.

## Where memory goes
| Area | What lives there | Shared? |
|---|---|---|
| Heap | Every object and array | All threads |
| Thread stacks | One frame per active method call: local variables, operands | One per thread |
| Metaspace | Class metadata (native memory; replaced PermGen in Java 8) | All threads |
| Code cache | Machine code from the JIT (the `CodeHeap` pools) | All threads |
| Direct and other native memory | NIO direct buffers, GC bookkeeping, thread structures | Process |

Each object starts with a small **header**, used for locking, the identity hash code and GC bookkeeping, plus a
pointer to its class. On a typical 64-bit JVM with compressed class pointers, the header is 12 bytes, and objects
are padded to a multiple of 8 bytes. So many small objects (for example boxed `Integer`s in a large list) cost
far more memory than the values they hold.

**Containers:** the JVM reads the container's memory limit. Without `-Xmx`, the maximum heap defaults to 25% of
it from 512 MB up; smaller limits get a larger share (half of 200 MB, but only about 126 MB of 400 MB). Set `-XX:MaxRAMPercentage` (often 50 to 75), and leave room for the non-heap areas above. The operating
system kills the whole process if the **total** goes over the limit, even when the heap has space.

## How garbage collection works, in brief
- An object is **live** if it can be reached from a **GC root**, such as a local variable on a thread's stack, a
  static field, or a JNI reference. Everything else is garbage, including cycles of objects that only point at
  each other.
- Most objects die young. So the heap is **generational**: new objects go into **eden**, and survivors of a few
  young collections are copied to **survivor** spaces and then **promoted** to the **old** generation. Young
  collections are frequent and cheap, because they only copy the few live objects.
- **Collectors:**

| Collector | Flag | Choose it for |
|---|---|---|
| G1 | `-XX:+UseG1GC` (the default on servers; on every machine from Java 27, JEP 523) | Balanced throughput and pause times; a pause target with `-XX:MaxGCPauseMillis` |
| ZGC | `-XX:+UseZGC` (add `-XX:+ZGenerational` on Java 21) | Very short pauses on large heaps, at some CPU cost |
| Parallel | `-XX:+UseParallelGC` | Batch jobs where total throughput matters more than pauses |
| Serial | `-XX:+UseSerialGC` | Small heaps and single-CPU containers (up to Java 26 the JVM picks it with one CPU or under 1792 MB) |

Change collectors only when measurements show a problem. Start with heap sizing and allocation rate: a service
that allocates less needs less GC.

## Which tool answers which question
| Question | Tool |
|---|---|
| Which JVM flags and version is this process running? | `jcmd <pid> VM.flags`, `jcmd <pid> VM.version` |
| How full is the heap, and how often does GC run? | `-Xlog:gc*` logs, `jstat -gcutil <pid> 1s`, `jcmd <pid> GC.heap_info` |
| What is every thread doing? Is there a deadlock? | `jcmd <pid> Thread.print` |
| What holds on to memory? | `jcmd <pid> GC.heap_dump file.hprof`, then a heap analyser such as Eclipse MAT |
| Where do CPU time, allocations and lock waits go? | `jcmd <pid> JFR.start duration=60s filename=rec.jfr`, then JDK Mission Control |
| How much native memory does each area use? | Start with `-XX:NativeMemoryTracking=summary`, then `jcmd <pid> VM.native_memory summary` |

## Worked example
This program asks the running JVM, through its management beans, which compiler and collectors it uses and
which memory pools it has. It then allocates far more short-lived memory than the heap can hold, to show
collection reclaiming it.

Save as `JvmTour.java`.

```java
import java.lang.management.GarbageCollectorMXBean;
import java.lang.management.ManagementFactory;
import java.lang.management.MemoryPoolMXBean;
import java.util.ArrayList;
import java.util.List;

public class JvmTour {
    public static void main(String[] args) {
        System.out.println("JIT: " + ManagementFactory.getCompilationMXBean().getName());
        for (GarbageCollectorMXBean gc : ManagementFactory.getGarbageCollectorMXBeans()) {
            System.out.println("collector: " + gc.getName());
        }
        for (MemoryPoolMXBean pool : ManagementFactory.getMemoryPoolMXBeans()) {
            System.out.println(pool.getType() + ": " + pool.getName());
        }

        long before = collections();
        List<byte[]> kept = new ArrayList<>();
        for (int i = 0; i < 10_000; i++) {
            byte[] chunk = new byte[64 * 1024];     // 64 KB, garbage straight away...
            if (i % 1_000 == 0) kept.add(chunk);    // ...except every thousandth one
        }
        System.out.println("allocated about 640 MB in a 256 MB heap");
        System.out.println("collections ran: " + (collections() > before));
        System.out.println("still reachable: " + kept.size() + " chunks");
    }

    static long collections() {
        long total = 0;
        for (GarbageCollectorMXBean gc : ManagementFactory.getGarbageCollectorMXBeans()) {
            total += Math.max(0, gc.getCollectionCount());
        }
        return total;
    }
}
```

Compile with `javac --release 21 JvmTour.java`, then run `java -XX:+UseG1GC -Xmx256m JvmTour`. Expected output
on a HotSpot JDK 21:

```text
JIT: HotSpot 64-Bit Tiered Compilers
collector: G1 Young Generation
collector: G1 Concurrent GC
collector: G1 Old Generation
Non-heap memory: CodeHeap 'non-nmethods'
Non-heap memory: Metaspace
Non-heap memory: CodeHeap 'profiled nmethods'
Non-heap memory: Compressed Class Space
Heap memory: G1 Eden Space
Heap memory: G1 Old Gen
Heap memory: G1 Survivor Space
Non-heap memory: CodeHeap 'non-profiled nmethods'
allocated about 640 MB in a 256 MB heap
collections ran: true
still reachable: 10 chunks
```

The program allocated more than twice the maximum heap and never ran out, because young collections reclaimed
each chunk once nothing referred to it. Only the 10 chunks in `kept` stayed reachable.

Now run it again with `-Xlog:gc` added. Each line is one collection: its type (`Pause Young`), the heap before and
after (`22M->0M`), the heap's current size, and the pause time.

## Practice and self-review
- Run with `-XX:+UseSerialGC`, and then with `-XX:+UseParallelGC`. Which lines change, and why?
- Change `i % 1_000` to `i % 2`, so that half the chunks stay reachable. What happens with `-Xmx256m`? Which
  `OutOfMemoryError` message appears, and what would a heap dump show as holding the memory?
- Run with `-Xlog:gc` and estimate how many megabytes per second the loop allocates.
- In your own words, explain why the first requests to a freshly started service are slower than later ones.

## References
- [HotSpot virtual machine garbage collection tuning guide (Java 21)](https://docs.oracle.com/en/java/javase/21/gctuning/)
- [The `java` command: GC and logging options](https://docs.oracle.com/en/java/javase/21/docs/specs/man/java.html)
- [Diagnostic tools: jcmd, JFR and native memory tracking](https://docs.oracle.com/en/java/javase/21/troubleshoot/diagnostic-tools.html)
- [`java.lang.management` package](https://docs.oracle.com/en/java/javase/21/docs/api/java.management/java/lang/management/package-summary.html)
