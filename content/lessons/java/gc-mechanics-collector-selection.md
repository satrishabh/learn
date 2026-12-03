**Baseline:** Java 21, with the changes up to JDK 27 (September 2026) called out where they matter. **Prerequisites:**
"JVM deep dive: class loading, memory and JIT" in this topic, and Java basics, collections and exceptions.

## What you will learn
- Explain what makes an object collectable, and why a memory leak in Java is a reachability bug.
- Describe the techniques collectors combine: marking, copying, compaction, generations, concurrent phases.
- Compare Serial, Parallel, G1, ZGC and Shenandoah by what they optimise.
- Choose a collector from a measured objective, and know which flags changed between Java 21 and 27.

## Reachability, not usefulness
A collector starts from the GC roots: local variables of live threads, static fields, JNI references and a few
JVM-internal ones. Everything it can reach by following references is live; everything else is garbage, whatever
its size or age. An object your program will never use again, but still reachable from a static map, a listener
list or a `ThreadLocal`, is live: the GC cannot help. That is what a Java memory leak is.

Reference strength changes this. A `WeakReference` does not keep its target alive: once only weak references
remain, the next collection that notices may clear them (the basis of `WeakHashMap`). `SoftReference` targets are
kept until memory runs low. Neither is a cache policy you control well; a bounded cache with explicit eviction
usually is.

Do not tie resources to collection. Files, sockets and database connections are closed with try-with-resources;
`finalize()` is deprecated for removal, and `Cleaner` is a safety net, not a plan.

## How collectors work
- **Marking** finds the live objects by tracing from the roots.
- **Copying (evacuation)** moves live objects into empty space, leaving whole regions free.
- **Compaction** slides live objects together so that free memory is contiguous.
- **Generations:** most objects die young. Collecting young objects often and old ones rarely is cheaper, because a
  young collection only touches the few survivors.
- **Stop-the-world vs concurrent:** a stop-the-world phase pauses every application thread. Concurrent phases run
  alongside the application, which shortens pauses but costs CPU and needs barriers on reads or writes.

Two numbers describe the load: the **allocation rate** (how fast garbage is created: churn, mostly cheap) and the
**live set** (what survives a full collection). A live set that grows after every collection is a retention bug or
a cache without bounds; a high allocation rate with a flat live set is churn.

## The collectors
| Collector | Optimises for | Pauses | Notes |
|---|---|---|---|
| Serial (`-XX:+UseSerialGC`) | Small footprint, one CPU | Stop-the-world, single thread | Small heaps and containers with one CPU |
| Parallel (`-XX:+UseParallelGC`) | Throughput | Stop-the-world, many threads | Batch jobs where pauses do not matter |
| G1 (`-XX:+UseG1GC`) | Balance of throughput and pauses | Mostly short, with a target (`-XX:MaxGCPauseMillis`, default 200 ms) | Heap split into regions; evacuates the regions with the most garbage first |
| ZGC (`-XX:+UseZGC`) | Very short pauses at any heap size | Sub-millisecond target, work done concurrently | Generational; uses more CPU and memory headroom |
| Shenandoah (`-XX:+UseShenandoahGC`) | Short pauses | Concurrent compaction | Included in OpenJDK builds such as Temurin, not in Oracle JDK |

A pause target is a goal the collector steers towards, not a guarantee. Huge objects (G1 "humongous" allocations,
half a region or more), a live set close to the heap size, or an allocation rate the concurrent phases cannot keep
up with all lead to longer pauses or full collections.

## What changed between Java 21 and 27
- **Default collector.** Since JDK 9, the JVM chose G1 unless the machine had a single CPU or less than 1792 MB of
  memory, where it chose Serial. A small container could get Serial without anyone asking. Since JDK 27 (JEP 523)
  the default is G1 in every environment. Check with `-Xlog:gc` or `-XX:+PrintCommandLineFlags`.
- **ZGC.** Java 21 added generational ZGC behind `-XX:+UseZGC -XX:+ZGenerational` (JEP 439). JDK 23 made generational
  the default (JEP 474) and JDK 24 removed the old mode (JEP 490): from 24, `-XX:+UseZGC` alone is generational, and
  `-XX:+ZGenerational` only produces a warning.
- **Shenandoah.** Generational Shenandoah arrived as experimental in JDK 24 (JEP 404) and became a product feature
  in JDK 25 (JEP 521).

## Choosing
Start from an objective: "p99 request latency under 50 ms at 2,000 requests per second, within 2 CPUs and 4 GB".
Measure the default first, with GC logging on (`-Xlog:gc*:file=gc.log`). Change one thing at a time: the heap
size, then the collector. Compare pause distributions and throughput over repeated runs, never one average. A
lower GC pause does not guarantee lower request latency: concurrent collectors take CPU from your threads.

## Worked example
Save as `GcDemo.java` and run it with `java GcDemo.java`. The first part shows reachability and the live set in
one JVM; the second starts a JVM with each collector flag and reads which collector it used from `-Xlog:gc`:

```java
import java.io.IOException;
import java.lang.management.ManagementFactory;
import java.lang.ref.WeakReference;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class GcDemo {
    static final Map<String, byte[]> CACHE = new HashMap<>();   // a static map: a GC root keeps it reachable

    public static void main(String[] args) throws Exception {
        // 1. Reachability decides what is collected, not usefulness.
        byte[] report = new byte[1_000_000];
        WeakReference<byte[]> weak = new WeakReference<>(report);
        CACHE.put("report-1", report);
        report = null;                       // no local reference left, but the cache still holds it
        collect();
        System.out.println("held by the cache: " + (weak.get() != null));
        CACHE.remove("report-1");            // now nothing strong refers to it
        collect();
        System.out.println("after removing it from the cache: " + (weak.get() != null));

        // 2. A retained live set survives every collection; churn does not.
        for (int i = 0; i < 64; i++) CACHE.put("page-" + i, new byte[1 << 20]);   // 64 MiB kept
        for (int i = 0; i < 2_000; i++) { byte[] tmp = new byte[1 << 20]; tmp[0] = 1; }   // 2 GiB of garbage
        collect();
        System.out.println("live heap after GC >= 64 MiB while cached: " + (usedMiB() >= 64));
        CACHE.clear();
        collect();
        System.out.println("live heap after GC < 32 MiB once cleared: " + (usedMiB() < 32));

        // 3. The collector is a JVM option: start a JVM with each one and ask which it used.
        String java = Path.of(System.getProperty("java.home"), "bin", "java").toString();
        for (String flag : List.of("-XX:+UseSerialGC", "-XX:+UseParallelGC", "-XX:+UseG1GC", "-XX:+UseZGC")) {
            System.out.println(flag + " -> " + collectorIn(java, flag));
        }
    }

    // System.gc() is only a request; with the default settings of these collectors it runs a full collection.
    static void collect() throws InterruptedException {
        System.gc();
        Thread.sleep(100);
    }

    static long usedMiB() {
        return ManagementFactory.getMemoryMXBean().getHeapMemoryUsage().getUsed() >> 20;
    }

    // -Xlog:gc prints "Using <collector>" when the JVM starts.
    static String collectorIn(String java, String flag) throws IOException, InterruptedException {
        Process p = new ProcessBuilder(java, flag, "-Xlog:gc", "-version").redirectErrorStream(true).start();
        List<String> using = new ArrayList<>();
        for (String line : new String(p.getInputStream().readAllBytes()).split("\\R")) {
            int at = line.indexOf("Using ");
            if (at >= 0) using.add(line.substring(at + 6));
        }
        p.waitFor();
        return String.join(", ", using);
    }
}
```

Expected output:

```text
held by the cache: true
after removing it from the cache: false
live heap after GC >= 64 MiB while cached: true
live heap after GC < 32 MiB once cleared: true
-XX:+UseSerialGC -> Serial
-XX:+UseParallelGC -> Parallel
-XX:+UseG1GC -> G1
-XX:+UseZGC -> The Z Garbage Collector
```

The weak reference survives while the cache holds the array, and is cleared once the cache lets go: the GC
followed references, nothing else. Two GiB of short-lived arrays leave nothing behind, while the 64 MiB in the
cache survive every collection: churn versus live set. The last four lines show that the collector is chosen
when the JVM starts. Run the same program with `-Xlog:gc` and no flag to see which one your JDK picks by default.

## Practice and self-review
- Run `java -Xlog:gc -XX:ActiveProcessorCount=1 -Xmx256m GcDemo.java` on JDK 21 or 25, then on JDK 27 if you have
  it. Which collector is used by default, and why does it differ?
- Remove `CACHE.clear()` and add another 64 pages in a loop until the program fails. Read the
  `OutOfMemoryError` message, then find the retention path with `jcmd <pid> GC.class_histogram`.
- Run the program with `-Xlog:gc*:file=gc.log` under G1 and then ZGC, and compare the pause times listed in the
  two logs. Which used more CPU time overall?
- Explain to a colleague why lower GC pauses did not lower their p99 request latency, using the words
  "concurrent", "CPU" and "allocation rate".

## References
- [GC tuning guide](https://docs.oracle.com/en/java/javase/21/gctuning/index.html)
- [Collector selection](https://docs.oracle.com/en/java/javase/21/gctuning/available-collectors.html)
- [JEP 523: Make G1 the Default Garbage Collector in All Environments](https://openjdk.org/jeps/523)
- [JEP 474: ZGC: Generational Mode by Default](https://openjdk.org/jeps/474)
- [JEP 490: ZGC: Remove the Non-Generational Mode](https://openjdk.org/jeps/490)
- [JEP 521: Generational Shenandoah](https://openjdk.org/jeps/521)
