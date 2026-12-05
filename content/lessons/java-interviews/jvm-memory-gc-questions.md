**Baseline:** Java 21 on HotSpot (the JVM in OpenJDK, Oracle JDK and Temurin). **Prerequisites:** none, but
the Java topic's JVM lessons go deeper.

JVM questions check whether you can reason about memory and performance problems, not whether you can recite
flag names.

## Memory areas

| Area | Holds | When it runs out |
|---|---|---|
| **Heap** | Objects and arrays, shared by all threads | `OutOfMemoryError: Java heap space` |
| **Thread stack** | One frame per method call: local variables, partial results | `StackOverflowError` |
| **Metaspace** | Class metadata, in native memory (it replaced PermGen in Java 8) | `OutOfMemoryError: Metaspace` |
| **Code cache** | Machine code produced by the JIT compiler | The JIT stops compiling, and performance drops |
| **Direct memory** | `ByteBuffer.allocateDirect`, used by NIO and Netty | `OutOfMemoryError: Direct buffer memory` |

`OutOfMemoryError: unable to create native thread` is not a heap problem. The process hit an operating system or
container limit on threads or memory.

**In containers**, the JVM reads the container's memory limit. Without `-Xmx`, the maximum heap defaults to 25%
of it from 512 MB up; smaller limits get a larger share. Set `-XX:MaxRAMPercentage` (often 50 to 75), and leave room for metaspace, thread stacks, direct buffers
and the code cache. A container killed with exit code 137 (OOMKilled) usually means total process memory exceeded
the limit, not that the heap was full.

## Class loading

- Loaders form a hierarchy: **bootstrap** (core classes like `java.lang.String`), **platform**, and
  **application** (your class path).
- **Parent delegation:** a loader asks its parent first, so your code can't replace `java.lang.String`.
- A class is loaded, then **linked** (verified, prepared, resolved), then **initialised**: its static initialisers
  run on first active use, such as calling a static method, reading a non-constant static field, or creating an
  instance.
- Reading a `static final` compile-time constant doesn't initialise the class, because the compiler copied the
  value into the caller.
- A class is identified by its name **and** its loader. Two loaders can load "the same" class as two different
  types, which is how application servers isolate apps, and causes `ClassCastException`s like `Foo cannot be cast
  to Foo`.

## Garbage collection

- Objects are live if they're **reachable** from GC roots: local variables on thread stacks, static fields, JNI
  references and similar. Java doesn't use reference counting, so cycles of unreachable objects are collected.
- **Generational hypothesis:** most objects die young. New objects go into the young generation (eden plus
  survivor spaces), which is collected often and cheaply. Objects that survive several collections are promoted
  to the old generation.
- **Collectors:**
  - **G1:** the default since Java 9 on "server-class" machines, and on every machine since Java 27 (JEP 523).
    It splits the heap into regions and aims for a pause-time target (`-XX:MaxGCPauseMillis`, default 200 ms).
  - **ZGC:** very short pauses on large heaps (`-XX:+UseZGC`). Generational mode arrived in Java 21
    (`-XX:+ZGenerational`), became the default in Java 23, and the only mode in Java 24.
  - **Parallel:** for batch jobs that care about throughput more than pauses.
  - **Serial:** for small heaps and single-CPU containers. Up to Java 26 the JVM picks it automatically when it
    sees one CPU or less than 1792 MB of memory, which surprises people in small containers; Java 27 picks G1
    there too.
- **Stop-the-world** pauses stop application threads. Concurrent collectors do most of their work alongside the
  application, at the cost of some CPU.
- `System.gc()` is only a request. `finalize()` is deprecated for removal: use try-with-resources or `Cleaner`.
- **Reference types:** strong (normal); soft (cleared under memory pressure); weak (cleared by the first GC that finds the
  object only weakly reachable); phantom (for cleanup after collection).

## "Can Java have memory leaks?"

Yes. A Java leak is an object that is still **reachable** but no longer needed. Common causes:
- static maps used as caches with no eviction;
- listeners that are registered and never removed;
- `ThreadLocal` values in pooled threads;
- unbounded queues;
- holding references in long-lived sessions.

**How to find one:**
1. GC logs (`-Xlog:gc*`) show old-generation usage after each full GC rising steadily.
2. Take a heap dump: `jcmd <pid> GC.heap_dump /tmp/heap.hprof`, or add `-XX:+HeapDumpOnOutOfMemoryError`.
3. Open it in Eclipse MAT or a similar tool. Look at the **dominator tree** and **retained size** to find what
   holds the memory, then the path to GC roots to find why it's reachable.

## The JIT

Code starts **interpreted**. Hot methods are compiled by C1 (fast compile, some optimisation), then by C2 (slow
compile, heavy optimisation). This is **tiered compilation**. The JIT inlines methods, removes unused code, and
uses **escape analysis** to avoid allocating objects that never leave a method. This is why a JVM is slower for
its first requests (**warm-up**), and why micro-benchmarks need JMH rather than a timing loop.

## Worked example

Save as `JvmDemo.java`.

```java
public class JvmDemo {
    static class Config {
        static { System.out.println("Config initialised"); }
        static final String NAME = "learn";     // compile-time constant: copied into callers
        static String region = "ap-south-1";    // reading this triggers initialisation
    }

    static int depth = 0;

    static void recurse() {
        depth++;
        recurse();
    }

    public static void main(String[] args) {
        System.out.println("start");
        System.out.println(Config.NAME);
        System.out.println(Config.region);

        try {
            recurse();
        } catch (StackOverflowError e) {
            System.out.println("StackOverflowError, deeper than 1000 frames: " + (depth > 1000));
        }

        ClassLoader app = JvmDemo.class.getClassLoader();
        System.out.println(app.getName() + " -> " + app.getParent().getName() + " -> "
                + String.class.getClassLoader());
    }
}
```

Compile it first with `javac JvmDemo.java`, then run `java JvmDemo`. (Running the source file directly loads it
through a different loader.) Expected output:

```text
start
learn
Config initialised
ap-south-1
StackOverflowError, deeper than 1000 frames: true
app -> platform -> null
```

`Config initialised` appears only when `region` is read. The `null` is the bootstrap loader, which isn't a Java
object.

## Interview questions

**Q: A container has a 1 GB memory limit and you set no `-Xmx`. How large can the heap grow?**
256 MB: `MaxRAMPercentage` defaults to 25. `java -XX:MaxRAM=1g -XX:+PrintFlagsFinal -version` reports `MaxHeapSize`
as 256 MB, and 768 MB with `-XX:MaxRAMPercentage=75`. Small limits behave differently. Below about 250 MB of memory,
`MinRAMPercentage` (50) applies instead, so 200 MB gave a 100 MB heap. From there up to 512 MB the heap stayed at
about 126 MB, the built-in default, so 400 MB also gave 126 MB, not 100; 25% takes over only above 512 MB. Print the
flags in the real container rather than guessing.

**Q: How do you find out which garbage collector the JVM chose?**
Run with `-Xlog:gc`; the first line says it, for example `Using G1`. With `-XX:ActiveProcessorCount=1` the same
JDK 21 printed `Using Serial`, which is what happens in a one-CPU container. On a running JVM, `jcmd <pid> VM.flags`
shows the `Use...GC` flag that is set.

**Q: Does an `OutOfMemoryError` kill the JVM?**
Not by itself. It's thrown in the thread that failed to allocate; if uncaught, only that thread dies. A thread
filling a 32 MB heap died, and `main` went on to print its message and exit with code 0, possibly with half-updated
state. In a container, add `-XX:+ExitOnOutOfMemoryError`: the same program printed "Terminating due to
java.lang.OutOfMemoryError: Java heap space" and exited with code 3, so the orchestrator restarts it.

**Q: Can you get an `OutOfMemoryError` without using up the heap?**
Yes. `new int[Integer.MAX_VALUE]` fails at once with "Requested array size exceeds VM limit", whatever `-Xmx` is,
while `new int[Integer.MAX_VALUE - 8]` in a 64 MB heap gives the usual "Java heap space". The message tells you
which limit you hit: metaspace, direct buffer memory and native threads each have their own.

**Q: Why might a `WeakHashMap` entry never be removed?**
Its key is still strongly reachable somewhere. After `System.gc()`, an entry keyed by `new String("built")` was
cleared, but the one keyed by the literal `"literal"` stayed: string literals are interned and stay reachable
while the class that uses them is loaded. Weak keys suit objects whose lifetime you don't control, not strings or boxed small numbers.

**Q: How do you see what fills the heap without taking a full dump?**
`jcmd <pid> GC.class_histogram` prints instance counts and bytes per class, largest first; for 200,000 strings in a
list, the top lines were `[B` (the strings' byte arrays) and `java.lang.String`. It counts live objects, which costs
a full GC, so take two histograms a few minutes apart and compare them, rather than running it in a loop.

## Practise it

**Practice:** Run any long-running Java program with `-Xlog:gc -Xmx64m`. Read three lines of the log, and say
which collector ran, what kind of pause it was, and how long it took. Then take a heap dump with `jcmd` and find
the largest object type.

## References
- [HotSpot GC tuning guide (Java 21)](https://docs.oracle.com/en/java/javase/21/gctuning/)
- [Troubleshooting memory leaks](https://docs.oracle.com/en/java/javase/21/troubleshoot/troubleshooting-memory-leaks.html)
- [Generational ZGC (JEP 439)](https://openjdk.org/jeps/439)
- [Java Virtual Machine Specification: loading, linking and initialising](https://docs.oracle.com/javase/specs/jvms/se21/html/jvms-5.html)
