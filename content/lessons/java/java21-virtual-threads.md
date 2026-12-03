**Baseline:** Java 21, no preview features unless explicitly stated. **Prerequisites:** Java basics, collections, exceptions, and basic OOP.

## What you will learn
Use virtual threads for many blocking tasks while protecting downstream capacity.

Virtual threads are lightweight Thread instances scheduled by the JVM on carrier platform threads. They were finalized in Java 21. They improve scalability for workloads that spend substantial time waiting; they do not make CPU-intensive calculations faster. Create a virtual thread per task rather than pooling virtual threads.

Many supported blocking operations let a virtual thread unmount so its carrier can do other work. Java 21 has pinning cases, including blocking while holding a synchronized monitor and native interactions. Investigate long-lived pinning before changing locks. These details are version-specific: later JDK releases change monitor pinning behavior.

Do not replace a database connection pool with unlimited connections. Use its existing bounds, and a Semaphore when a separate resource limit is needed. Bound admitted work too: millions of waiting virtual threads still consume memory. Avoid expensive per-thread caches in ThreadLocal.

## Worked example
Save as VirtualThreadsDemo.java.

```java
import java.util.ArrayList;
import java.util.concurrent.*;

public class VirtualThreadsDemo {
    public static void main(String[] args) throws Exception {
        var gate = new Semaphore(4);
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            var results = new ArrayList<Future<Integer>>();
            for (int i = 0; i < 20; i++) {
                final int id = i;
                results.add(executor.submit(() -> {
                    gate.acquire();
                    try {
                        Thread.sleep(10); // Simulated blocking work, not a benchmark
                        return id;
                    } finally {
                        gate.release();
                    }
                }));
            }
            int total = 0;
            for (var result : results) total += result.get();
            System.out.println(total);
        }
    }
}
```

Compile with `javac --release 21 VirtualThreadsDemo.java`; run `java VirtualThreadsDemo`. Expected output:

```text
190
```

At most four tasks hold permits. The small task count bounds this example's admitted work.

## Practice and self-review
Add active and peak-active counters and verify peak activity is at most four. Compare blocking and CPU workloads without asserting a fixed speedup. Explain permit cleanup on interruption and why the semaphore is acquired inside try/finally only after acquire succeeds.

## References
- [Virtual threads and Java 21 pinning](https://docs.oracle.com/en/java/javase/21/core/virtual-threads.html)
- [Semaphore and executors](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/package-summary.html)