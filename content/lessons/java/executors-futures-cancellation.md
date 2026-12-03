**Baseline:** Java 21, no preview features unless explicitly stated. **Prerequisites:** Java basics, collections, exceptions, and basic OOP.

## What you will learn
Separate task submission from execution and account for task failure and service shutdown.

Runnable produces no result; Callable can produce a result and throw an exception. An ExecutorService schedules tasks; Future represents a result or failure. `get()` can block and wraps task failures in ExecutionException. A timed `get` bounds the caller's wait, not the task's lifetime.

Cancellation is cooperative. `cancel(true)` requests interruption; it cannot guarantee that arbitrary work stops. Propagate InterruptedException where possible. If a layer must catch it and cannot propagate, restore interruption with `Thread.currentThread().interrupt()` and stop or return appropriately.

A fixed pool bounds worker count but its default queue can grow without bound. For a production overload policy, configure a bounded ThreadPoolExecutor queue and decide how rejection reaches the caller. Never discard submitted Futures if failures need to be reported.

## Worked example
Save as FuturesDemo.java.

```java
import java.util.concurrent.*;

public class FuturesDemo {
    public static void main(String[] args) throws Exception {
        try (var pool = Executors.newFixedThreadPool(2)) {
            Future<Integer> answer = pool.submit(() -> 6 * 7);
            System.out.println(answer.get(1, TimeUnit.SECONDS));
        }
    }
}
```

Compile with `javac --release 21 FuturesDemo.java`, then run `java FuturesDemo`. Expected output:

```text
42
```

Executor close waits for termination; a timed get does not make this whole scope time-bounded.

## Practice and self-review
Add a task that throws, then an interruptible task that times out and is cancelled. Verify the failure reaches the caller and the worker exits. Explain queue capacity, rejection behavior, and why ignoring interruption can delay shutdown.

## References
- [Executors, futures and queues](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/package-summary.html)