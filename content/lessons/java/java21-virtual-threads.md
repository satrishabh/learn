**Baseline:** Java 25. Virtual threads are final since Java 21 (JEP 444); since JDK 24, `synchronized` no longer pins them (JEP 491), and the lesson shows both behaviours.
No preview features. **Prerequisites:** "Threads, lifecycle and the Java Memory Model" and "Executors, futures,
cancellation and overload" in this topic.

## What you will learn
- Explain how virtual threads differ from platform threads, and which workloads they help.
- Run one virtual thread per task, and bound the resources they reach instead of the threads.
- Recognise pinning, find it with JFR, and know how it changed after Java 21.
- Avoid the habits from thread pools that do not carry over.

## Platform threads and virtual threads
Virtual threads are lightweight `Thread` instances scheduled by the JVM on carrier platform threads. They were
finalized in Java 21. A platform thread is a thin wrapper around an operating-system thread: about a megabyte of
reserved stack, and a kernel context switch to change threads, so a server can afford thousands at most. A virtual
thread's stack lives on the heap and grows as needed, and the JVM schedules virtual threads onto a small pool of
carrier platform threads (by default one per CPU core), so millions are possible.

When a virtual thread blocks in most JDK operations (`sleep`, `java.util.concurrent` locks and queues, socket
I/O), it *unmounts*: its stack is saved and the carrier runs another virtual thread. That is the whole gain. Many
filesystem operations cannot unmount because of OS limits; the scheduler then temporarily adds a carrier to
compensate. They improve scalability for workloads that spend substantial time waiting; they do not make
CPU-intensive calculations faster, because a computation never unmounts.

Create them with `Executors.newVirtualThreadPerTaskExecutor()`, `Thread.ofVirtual().start(task)` or
`Thread.startVirtualThread(task)`. Spring Boot runs request handling on virtual threads with
`spring.threads.virtual.enabled=true`.

## Habits that do not carry over
- **Do not pool them.** A pool exists to reuse expensive threads; virtual threads are cheap. Create a virtual
  thread per task rather than pooling virtual threads.
- **Limit resources, not threads.** A fixed pool used to cap concurrency as a side effect. Now cap it explicitly: do
  not replace a database connection pool with unlimited connections. Use its existing bounds, and a `Semaphore` when
  a separate resource limit is needed.
- **Bound admitted work too.** Millions of waiting virtual threads still consume memory: shed load at the edge
  instead of accepting everything.
- **Avoid expensive per-thread caches in `ThreadLocal`.** With a thread per task, a cached object is created for
  every task and never reused. Scoped values (final since JDK 25, JEP 506) suit passing request context.

## Pinning
Sometimes a virtual thread cannot unmount while it blocks; it is *pinned*, and its carrier is stuck with it. In Java
21 this happens when a virtual thread blocks while holding a `synchronized` monitor (or in `Object.wait()`), and
while it runs native code. Short pinned sections are harmless; long or frequent ones exhaust the few carriers and
the whole application stalls. Find them with the JFR event `jdk.VirtualThreadPinned` (recorded when a pinned
block lasts more than 20 ms by default), or in Java 21 with `-Djdk.tracePinnedThreads=full`, which prints the stack.

Investigate long-lived pinning before changing locks. In Java 21 the fix for a hot spot is to use a
`ReentrantLock` instead of `synchronized` around the blocking call. JDK 24 (JEP 491) made `synchronized` and
`Object.wait()` unmount like any other blocking operation, and removed `jdk.tracePinnedThreads`; native code is
still a pinning case, and the JFR event still reports it.

## Worked example
Save as `VirtualThreadsDemo.java` and run it with `java VirtualThreadsDemo.java`. The output below is from
Java 25:

```java
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.Semaphore;
import java.util.concurrent.atomic.AtomicInteger;
import jdk.jfr.Recording;
import jdk.jfr.consumer.RecordingFile;

public class VirtualThreadsDemo {
    public static void main(String[] args) throws Exception {
        // 1. A virtual thread is an ordinary Thread object, built with Thread.ofVirtual().
        Thread vt = Thread.ofVirtual().name("worker-", 0).start(() -> { });
        vt.join();
        System.out.println(vt.getName() + " virtual: " + vt.isVirtual());

        // 2. 10,000 tasks that each block for 100 ms: one virtual thread per task, no pool to size.
        long start = System.nanoTime();
        try (ExecutorService executor = Executors.newVirtualThreadPerTaskExecutor()) {
            for (int i = 0; i < 10_000; i++) executor.submit(() -> { Thread.sleep(100); return null; });
        }
        long seconds = Duration.ofNanos(System.nanoTime() - start).toSeconds();
        System.out.println("10,000 sleeping tasks done in under 5 s: " + (seconds < 5)
                + " (a pool of 10 platform threads needs 100 s)");

        // 3. Protect a downstream resource: at most 4 tasks inside at once, however many threads wait.
        Semaphore gate = new Semaphore(4);
        AtomicInteger active = new AtomicInteger(), peak = new AtomicInteger();
        List<Future<Integer>> results = new ArrayList<>();
        try (ExecutorService executor = Executors.newVirtualThreadPerTaskExecutor()) {
            for (int i = 0; i < 20; i++) {
                int id = i;
                results.add(executor.submit(() -> {
                    gate.acquire();                      // outside try: release only what was acquired
                    try {
                        peak.accumulateAndGet(active.incrementAndGet(), Math::max);
                        Thread.sleep(10);
                        return id;
                    } finally {
                        active.decrementAndGet();
                        gate.release();
                    }
                }));
            }
        }
        int total = 0;
        for (Future<Integer> r : results) total += r.get();
        System.out.println("sum of ids: " + total + ", peak inside the gate <= 4: " + (peak.get() <= 4));

        // 4. Pinning: blocking inside synchronized keeps the carrier busy in Java 21. JFR reports it.
        Path file = Files.createTempFile("pinning", ".jfr");
        Object lock = new Object();
        try (Recording recording = new Recording()) {
            recording.enable("jdk.VirtualThreadPinned").withThreshold(Duration.ofMillis(10));
            recording.start();
            Thread.ofVirtual().start(() -> {
                synchronized (lock) {
                    try { Thread.sleep(50); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
                }
            }).join();
            recording.stop();
            recording.dump(file);
        }
        boolean pinned = RecordingFile.readAllEvents(file).stream()
                .anyMatch(e -> e.getEventType().getName().equals("jdk.VirtualThreadPinned"));
        System.out.println("Java " + Runtime.version().feature() + ": sleep inside synchronized pinned the carrier: " + pinned);
        Files.delete(file);
    }
}
```

Expected output:

```text
worker-0 virtual: true
10,000 sleeping tasks done in under 5 s: true (a pool of 10 platform threads needs 100 s)
sum of ids: 190, peak inside the gate <= 4: true
Java 25: sleep inside synchronized pinned the carrier: false
```

On Java 21 the first three lines are the same and the last one is
`Java 21: sleep inside synchronized pinned the carrier: true`.

Ten thousand tasks that each wait 100 ms finish in a fraction of a second, because a waiting virtual thread holds
no carrier. The semaphore, not the number of threads, keeps at most four tasks inside the gate. The last line
depends on the JDK: from JDK 24 a virtual thread blocked inside `synchronized` releases its carrier (JEP 491), so
JFR records no pinned event; on Java 21 the same code pins the carrier for the whole 50 ms.

## Practice and self-review
- Replace the 100 ms sleep with a CPU-bound loop of similar length. How long do the 10,000 tasks take now, and why
  do virtual threads not help?
- In step 4, replace `synchronized` with a `ReentrantLock` and run on Java 21. Is a pinned event still recorded?
- Run step 2 with `Executors.newFixedThreadPool(200)` and compare the time. Then explain why raising the pool size
  is not the same fix.
- Explain permit cleanup on interruption, and why `gate.acquire()` is called before the `try` whose `finally`
  releases the permit.
- A service moved to virtual threads now opens 3,000 database connections and the database refuses them. What
  limit was lost, and where does it belong now?

## References
- [Virtual threads and Java 21 pinning](https://docs.oracle.com/en/java/javase/21/core/virtual-threads.html)
- [Semaphore and executors](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/package-summary.html)
- [JEP 444: Virtual Threads](https://openjdk.org/jeps/444)
- [JEP 491: Synchronize Virtual Threads without Pinning](https://openjdk.org/jeps/491)
