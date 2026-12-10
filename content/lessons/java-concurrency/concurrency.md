**Baseline:** Java 25. The worked example also runs on Java 21 with the same output. **Prerequisites:** "Collections: choosing List, Set, Map and Deque, equality and immutability", lambdas and exceptions.

## What you will learn

- Why threads that share objects give wrong answers, and the two basic fixes.
- How an `ExecutorService` runs tasks and hands back results and failures through a `Future`.
- What a virtual thread is, when it helps, and when it does not.
- Where the rest of this topic goes: the memory model, executors, locks, atomics, virtual threads in depth and
  structured concurrency.

Concurrency shows up in almost every backend: a web server handles many requests at once, a batch job loads many
files at once, a service calls three others in parallel. It is also one of the most asked interview topics, because
its bugs are silent: the code compiles, the tests usually pass, and production gives wrong numbers.

## Threads share the heap

A thread is one path of execution. All threads in a JVM share the same heap, so two threads can read and write the
same object. That is what makes them useful (they can work on the same data) and dangerous.

`count++` looks like one step but is three: read the value, add one, write it back. If two threads both read 7,
both write 8, and one update is lost. The Java Language Specification calls two such accesses, when nothing orders
them, a **data race** (JLS 17.4.5). The worked example runs two threads that each add one a million times:

```text
1 plain int: 1097258
2 AtomicInteger: 2000000
```

The plain `int` lost about 900,000 updates on that run, and a different number on every run. The two basic fixes:

- **Make the step atomic.** `AtomicInteger.incrementAndGet()` does the read, add and write as one operation.
- **Make the threads take turns.** A `synchronized` block or a `ReentrantLock` lets one thread at a time run the code.

There is a third fix, and it is often the best one: **do not share.** Give each task its own data, have it return a
result, and combine the results in one thread. The rest of this lesson uses that style.

Seeing another thread's writes also needs an order. `Thread.start()` happens-before anything in the started thread,
and everything a thread did happens-before another thread returns from `join()` on it (JLS 17.4.5). That is why the
example can read the counters safely after `join()`.

## Executors: tasks instead of threads

Creating and tracking threads by hand is error-prone. An `ExecutorService` separates *what* to run (a task) from
*how* it runs (which threads). `submit` returns a `Future`:

- `get()` waits and returns the task's result.
- If the task threw, `get()` throws an `ExecutionException`; the task's own exception is its `getCause()`.

Since Java 19, `ExecutorService` is `AutoCloseable`. Its `close()` stops new tasks and waits until the submitted
ones finish, so try-with-resources gives every task a clear end.

## Platform threads and virtual threads

A **platform thread** wraps an operating-system thread. It is expensive, so servers keep a fixed pool of them. When
every pooled thread is blocked waiting for a database, new work queues while the CPU sits idle.

A **virtual thread** (final in Java 21, JEP 444) is also a `java.lang.Thread`, but the JVM schedules it on a small
number of platform threads called carriers. When a virtual thread blocks in a supported operation, such as `sleep`
or most I/O, the JVM unmounts it and the carrier runs another virtual thread:

```mermaid
flowchart LR
    subgraph Virtual["10,000 virtual threads"]
        V1["task 1: waiting on the database"]
        V2["task 2: running"]
        V3["task 3: running"]
        V4["task 4 ... 10,000: waiting"]
    end
    subgraph Carriers["a few carrier platform threads"]
        C1["carrier 1"]
        C2["carrier 2"]
    end
    V2 --> C1
    V3 --> C2
    V1 -. "unmounted while it waits" .-> Carriers
    V4 -. "mounted when they can run" .-> Carriers
```

`PoolCompare.java` runs 2,000 tasks that each wait 100 ms, first on a pool of 100 platform threads, then with one
virtual thread per task:

```java
import java.time.Duration;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class PoolCompare {
    static long run(ExecutorService executor) {
        long start = System.nanoTime();
        try (executor) {
            for (int i = 0; i < 2_000; i++) {
                executor.submit(() -> {
                    Thread.sleep(Duration.ofMillis(100));   // a blocking call
                    return null;
                });
            }
        }
        return Duration.ofNanos(System.nanoTime() - start).toMillis();
    }

    public static void main(String[] args) {
        System.out.println("fixed pool of 100 threads: " + run(Executors.newFixedThreadPool(100)) + " ms");
        System.out.println("virtual thread per task:   " + run(Executors.newVirtualThreadPerTaskExecutor()) + " ms");
    }
}
```

One run on JDK 25 on a machine with 12 CPUs:

```text
fixed pool of 100 threads: 2031 ms
virtual thread per task:   122 ms
```

The pool can only wait 100 at a time, so 2,000 waits take 20 rounds of 100 ms. The virtual threads all wait at once.
Virtual threads change the cost of *waiting*. They do not make computation faster: tasks that use the CPU for 100 ms
still need CPU time, and a few carriers give no more of it than a pool would.

Two rules from JEP 444 and the JDK's virtual threads guide: create a new virtual thread for each task, and never pool
them. In Java 21, a virtual thread that blocks inside `synchronized` stays pinned to its carrier; Java 24 removed
nearly all of that pinning (JEP 491). If your code still runs on 21, prefer `ReentrantLock` around blocking calls.

Virtual threads change the cost of a thread, not the rules of correctness: the lost updates above happen on virtual
threads too.

## Where this topic goes next

- "Threads, lifecycle and the Java Memory Model": thread states, `volatile`, happens-before in depth.
- "Executors, futures, cancellation and overload": pool sizing, timeouts, cancellation and back-pressure.
- "Locks, conditions and deadlock prevention" and "Atomics, concurrent collections and coordination".
- "Java 21 virtual threads and resource limits" and "CompletableFuture and structured concurrency boundaries".

## Common mistakes

- Updating a shared `int`, `long` or `HashMap` from several threads without an atomic, a lock or a concurrent
  collection, and trusting a test that passed once.
- Calling `get()` and ignoring `ExecutionException`, so a failed task looks like a hang or a missing value.
- Forgetting to shut an executor down. Use try-with-resources.
- Pooling virtual threads, or putting a small fixed pool behind them: the pool becomes the limit again.
- Expecting virtual threads to speed up CPU-bound work.
- Using threads to protect a scarce resource. Limit database calls with a semaphore or a connection pool, not with the
  number of threads.

## Worked example

`ConcurrencyBasics.java` records lesson views from two threads without and with an atomic, checks which threads are
virtual, then loads progress for 10,000 learners on virtual threads. Learner 42 has no progress row, so that one
task fails. Run it with `java ConcurrencyBasics.java`.

```java
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;

public class ConcurrencyBasics {
    static int plainViews = 0;                              // shared, no protection
    static final AtomicInteger atomicViews = new AtomicInteger();

    // Two threads each record a million lesson views.
    static void recordViews() throws InterruptedException {
        Runnable work = () -> {
            for (int i = 0; i < 1_000_000; i++) {
                plainViews++;                               // read, add, write: three steps
                atomicViews.incrementAndGet();              // one atomic step
            }
        };
        Thread a = Thread.ofPlatform().start(work);
        Thread b = Thread.ofPlatform().start(work);
        a.join();                                           // join: wait, and see what the thread wrote
        b.join();
    }

    static int loadProgress(int learnerId) throws InterruptedException {
        Thread.sleep(Duration.ofMillis(100));               // stands in for a database call
        if (learnerId == 42) throw new IllegalStateException("no progress row for learner 42");
        return learnerId % 10;                              // lessons completed
    }

    public static void main(String[] args) throws Exception {
        recordViews();
        System.out.println("1 plain int: " + plainViews);
        System.out.println("2 AtomicInteger: " + atomicViews.get());

        Thread platform = Thread.ofPlatform().unstarted(() -> {});
        Thread virtual = Thread.ofVirtual().unstarted(() -> {});
        System.out.println("3 isVirtual: platform " + platform.isVirtual() + ", virtual " + virtual.isVirtual());

        long start = System.nanoTime();
        List<Future<Integer>> results = new ArrayList<>();
        try (ExecutorService executor = Executors.newVirtualThreadPerTaskExecutor()) {
            for (int learner = 0; learner < 10_000; learner++) {
                int id = learner;
                results.add(executor.submit(() -> loadProgress(id)));
            }
        }                                                   // close() waits for every task
        long millis = Duration.ofNanos(System.nanoTime() - start).toMillis();

        int completed = 0, failed = 0;
        String firstError = "";
        for (Future<Integer> f : results) {
            try {
                completed += f.get();
            } catch (ExecutionException e) {                // the task's exception, wrapped
                failed++;
                firstError = e.getCause().getClass().getSimpleName() + ": " + e.getCause().getMessage();
            }
        }
        System.out.println("4 " + results.size() + " tasks, " + failed + " failed, lessons completed " + completed);
        System.out.println("5 first error: " + firstError);
        System.out.println("6 10,000 waits of 100 ms finished in under 5 s: " + (millis < 5_000));
    }
}
```

Output on JDK 25:

```text
1 plain int: <varies; usually well under 2000000>
2 AtomicInteger: 2000000
3 isVirtual: platform false, virtual true
4 10000 tasks, 1 failed, lessons completed 44998
5 first error: IllegalStateException: no progress row for learner 42
6 10,000 waits of 100 ms finished in under 5 s: true
```

Line 1 changed on every run: 1097258, 1086451 and 1263528 on three runs on JDK 25, 1236248, 1369168 and 1271492 on
JDK 21. Line 2 never changes. Line 4: learners 0 to 9,999 complete `id % 10` lessons each, 45,000 in all, minus the 2
that learner 42 would have had. Line 5 shows the failure arriving as an `ExecutionException` whose cause is the
task's own exception. Line 6 holds because the 10,000 waits overlap; a pool of 100 platform threads would need about
10 seconds.

## Practice and self-review

1. Replace `plainViews++` with a `synchronized` method and check that line 1 becomes 2000000.
2. Swap the virtual executor for `Executors.newFixedThreadPool(100)`. Predict line 6 before you run it.
3. Replace the sleep with 100 ms of computation. Do virtual threads still help? Why not?
4. The Practice room exercise for this lesson asks you to load progress for many learners on virtual threads and
   report the total and the failures.

Self-review: explain to a colleague, in three sentences, why `count++` on a shared field loses updates and two ways to
fix it.

## References

- [JLS 25, chapter 17: Threads and Locks (17.4.5 happens-before order and data races)](https://docs.oracle.com/javase/specs/jls/se25/html/jls-17.html)
- [JEP 444: Virtual Threads](https://openjdk.org/jeps/444)
- [JEP 491: Synchronize Virtual Threads without Pinning](https://openjdk.org/jeps/491)
- [Virtual Threads (Java SE 25 Core Libraries guide)](https://docs.oracle.com/en/java/javase/25/core/virtual-threads.html)
- [ExecutorService (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/concurrent/ExecutorService.html)
- [Executors (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/concurrent/Executors.html)
- [Future (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/concurrent/Future.html)
- [AtomicInteger (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/concurrent/atomic/AtomicInteger.html)
- [Thread (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Thread.html)
