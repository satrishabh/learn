**Baseline:** Java 21. **Prerequisites:** "Collections: choosing List, Set, Map and Deque, equality and immutability", lambdas and exceptions.

## What you will learn
You will run tasks through an executor and learn when Java 21 virtual threads help.

## Threads and executors
Threads in one JVM share the heap, so two threads can change the same object. That sharing brings both the speed-up and the bugs.

An `ExecutorService` separates what to run from how it runs, so you do not track threads by hand. You `submit` a task and get a `Future`. Its `get()` waits for the result, or throws an `ExecutionException` that wraps the task's exception. Since Java 19, `ExecutorService` is `AutoCloseable`, so in Java 21 try-with-resources shuts it down and waits for submitted tasks.

## Platform threads and virtual threads
A platform thread wraps an operating-system thread and costs real memory, so servers pool a few hundred. When every pooled thread is blocked on a database call, new requests queue while the CPU sits idle.

A virtual thread is a `Thread` that the JVM schedules on a few carrier platform threads. When it blocks on `sleep` or supported I/O, the JVM unmounts it and the carrier runs another. Virtual threads are final in Java 21. In Java 21, though, a virtual thread that blocks inside a `synchronized` block stays pinned to its carrier; use a `ReentrantLock` around blocking calls. Java 24 removed that limit. They help when tasks mostly wait, not with CPU-heavy work. Create one per task; do not pool them.

They change the cost of a thread, not the rules of correctness. Tasks that update the same `HashMap` still need a lock or a concurrent collection. Prefer tasks that return values, combined by one thread.

## Worked example
Save as `VirtualDemo.java` and run `java VirtualDemo.java`:

```java
import java.time.Duration;
import java.util.ArrayList;
import java.util.concurrent.*;

public class VirtualDemo {
    public static void main(String[] args) throws Exception {
        long start = System.nanoTime();
        var futures = new ArrayList<Future<Integer>>();
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            for (int i = 0; i < 10_000; i++) {
                final int id = i;
                futures.add(executor.submit(() -> {
                    Thread.sleep(Duration.ofMillis(100)); // stands in for a network call
                    return id;
                }));
            }
        } // close() waits for every submitted task
        long sum = 0;
        for (var f : futures) sum += f.get();
        long ms = Duration.ofNanos(System.nanoTime() - start).toMillis();
        System.out.println("tasks=" + futures.size() + " sum=" + sum);
        System.out.println("elapsed under 5s: " + (ms < 5_000));
    }
}
```

Expected output:

```text
tasks=10000 sum=49995000
elapsed under 5s: true
```

Each task waits 100 ms. A pool of 100 platform threads would need about 10 seconds for 10,000 tasks. Virtual threads let them all wait at once.

## Practice and self-review
- Use `Executors.newFixedThreadPool(100)` instead. Why does the second line become `false`?
- Throw an exception when `id == 42`. Where does it surface, and as which type?
- Replace the sleep with 100 ms of computation. Do virtual threads still help? Then read "Threads, lifecycle and the Java Memory Model".

## References
- [Virtual threads](https://docs.oracle.com/en/java/javase/21/core/virtual-threads.html)
- [java.util.concurrent API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/package-summary.html)
