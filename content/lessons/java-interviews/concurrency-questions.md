**Baseline:** Java 21. **Prerequisites:** the Java topic's concurrency lessons, or basic threads and executors.

Concurrency is where Java interviews get hard. Answer with the **Java Memory Model** in mind: two threads must
agree on what each can see, not only on who goes first.

## Three problems, three kinds of tool

1. **Atomicity:** `count++` is three steps (read, add, write). Two threads can interleave them and lose an
   update. Fix it with a lock (`synchronized`, `ReentrantLock`) or an atomic class (`AtomicInteger`, `LongAdder`).
2. **Visibility:** without synchronisation, a thread may never see another thread's write. It may be cached, or
   the reads and writes may be reordered. Fix it with `volatile`, a lock, or a concurrent collection.
3. **Ordering:** the compiler and CPU may reorder instructions that look independent. **Happens-before** rules
   say which writes are guaranteed visible to which reads.

## Happens-before, the rules to quote

- Unlocking a monitor happens-before every later lock of the same monitor.
- A write to a `volatile` field happens-before every later read of that field.
- `Thread.start()` happens-before the started thread's actions. A thread's actions happen-before another thread
  returns from `join()` on it.
- Submitting a task to an executor happens-before the task runs. The task's actions happen-before `Future.get()`
  returns.

## `volatile`

`volatile` guarantees visibility and ordering for a single variable. It does **not** make compound actions
atomic: `volatileCount++` still loses updates. Good uses: a stop flag read by a worker loop, or safe publication
of an immutable object. **Double-checked locking** for a lazy singleton is correct only when the field is
`volatile`. A holder class or an `enum` singleton is simpler.

## `synchronized` versus `ReentrantLock`

Both give mutual exclusion and visibility, and both are reentrant (the owning thread can lock again).
`ReentrantLock` adds:
- `tryLock()` and `tryLock(timeout)`, so you can give up instead of waiting forever;
- `lockInterruptibly()`;
- an optional fair ordering;
- several `Condition` objects per lock.

It must be released in `finally`. Use `synchronized` by default, and `ReentrantLock` when you need one of these.
`ReadWriteLock` lets many readers in at once, and helps only when reads are frequent and slow.

## `wait`, `notify` and `sleep`

`wait()` must be called while holding the object's monitor. It releases the monitor while waiting. Always call it
in a loop that re-checks the condition, because wake-ups can be spurious. `sleep()` keeps any locks the thread
holds. In new code, prefer `BlockingQueue`, `CountDownLatch` or `Semaphore` to `wait` and `notify`.

## Deadlock

A deadlock needs all four conditions: mutual exclusion, hold and wait, no pre-emption, and a circular wait.
Remove one of them. The usual fix is a **global lock order**, for example always locking the lower account id
first. Alternatives are `tryLock` with a timeout and back-off, or not holding one lock while taking another.
A thread dump (`jstack <pid>` or `jcmd <pid> Thread.print`) reports Java-level deadlocks explicitly.

## Executors and thread pools

- Don't create a `new Thread` per task for platform threads. Use an `ExecutorService`.
- `Executors.newFixedThreadPool` uses an **unbounded queue**. Under overload, tasks pile up until memory runs out.
  In production, build a `ThreadPoolExecutor` with a bounded queue and a rejection policy you chose on purpose.
- **Sizing:** for CPU-bound work, about the number of cores. For I/O-bound work, more threads, limited by what
  the downstream (such as a database connection pool) can handle.
- Shut executors down. Since Java 19, `ExecutorService` is `AutoCloseable`, and `close()` waits for submitted tasks (on Java 21, a virtual-thread-per-task executor stops waiting for cancelled ones: JDK-8347039, fixed in 25).
- `ThreadLocal` values in a pooled thread live as long as the thread. Clear them in `finally`, or they leak data
  between requests.

## `CompletableFuture`

- `thenApply` transforms a result. `thenCompose` chains another async call (like `flatMap`). `thenCombine` joins
  two independent results. `exceptionally` and `handle` recover from failure.
- Without an executor argument, the `*Async` methods run on the common `ForkJoinPool`. Pass your own executor for
  blocking I/O.
- Use `orTimeout` or `completeOnTimeout` so that a stuck call can't hang the whole request.

## Virtual threads (Java 21)

Virtual threads are cheap threads scheduled by the JVM onto a few platform "carrier" threads. They help when you
have many tasks that **block on I/O**, using simple blocking code. They don't make CPU-bound work faster.
Create one per task (`Executors.newVirtualThreadPerTaskExecutor()`), don't pool them, and limit access to
scarce resources with a `Semaphore` or a connection pool. In Java 21, blocking inside `synchronized` **pins** the
virtual thread to its carrier. JDK 24 removed most of this pinning (JEP 491).

## The coordination toolbox

| Tool | Use it when |
|---|---|
| `CountDownLatch` | One or more threads wait until N events have happened. Single use |
| `CyclicBarrier` | N threads wait for each other at a point, repeatedly |
| `Semaphore` | At most N threads may use a resource at once |
| `BlockingQueue` | Producer-consumer hand-off with back-pressure (`put` blocks when a bounded queue is full) |
| `ConcurrentHashMap.compute`/`merge` | Atomic read-modify-write on one key |
| `LongAdder` | A hot counter with many writers and few reads |

## Worked example

Save as `ConcurrencyDemo.java`.

```java
import java.util.ArrayList;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;

public class ConcurrencyDemo {
    static int unsafeCount = 0;
    static int lockedCount = 0;
    static final Object lock = new Object();

    public static void main(String[] args) throws Exception {
        var atomic = new AtomicInteger();
        try (ExecutorService pool = Executors.newFixedThreadPool(8)) {
            var futures = new ArrayList<Future<?>>();
            for (int t = 0; t < 8; t++) {
                futures.add(pool.submit(() -> {
                    for (int i = 0; i < 100_000; i++) {
                        unsafeCount++;                          // read, add, write: a race
                        synchronized (lock) { lockedCount++; }
                        atomic.incrementAndGet();
                    }
                }));
            }
            for (var f : futures) f.get();  // wait, surface failures, and see the tasks' writes
        }
        System.out.println("synchronized " + lockedCount + ", atomic " + atomic.get());
        System.out.println("unsafe " + unsafeCount);

        CompletableFuture<Integer> price = CompletableFuture.supplyAsync(() -> 120);
        CompletableFuture<Integer> discount = CompletableFuture.supplyAsync(() -> 20);
        int total = price.thenCombine(discount, (p, d) -> p - d)
                .orTimeout(1, TimeUnit.SECONDS)
                .join();
        System.out.println("total " + total);
    }
}
```

Run `java ConcurrencyDemo.java`. Expected output:

```text
synchronized 800000, atomic 800000
unsafe <usually less than 800000, and different on every run>
total 100
```

Run it a few times. The unsafe count changes because updates are lost in the race. A test that passes once proves
little about thread safety.

## Interview questions

**Q: What happens if you call `thread.run()` instead of `thread.start()`?**
The `Runnable` runs on the calling thread, like any method call. A thread named `worker` printed `run on main` for
`run()` and `run on worker` for `start()`. No new thread exists until `start()` is called.

**Q: Can a worker loop `while (!stop) {}` miss `stop = true` if the field isn't `volatile`?**
Yes. With a plain `static boolean stop`, the worker was still spinning three seconds after `main` set the flag, in
three out of three runs on JDK 21: the JIT compiler may read the field once and hoist it out of the loop, which the
memory model allows because nothing orders the two threads. With `volatile`, the worker stopped at once. The
behaviour without `volatile` isn't guaranteed either way, so a test that happens to pass proves nothing.

**Q: A `ThreadPoolExecutor` has core 2, max 4 and a queue of 2. When does the third thread start?**
Not on the third task. Tasks 1 and 2 started core threads, tasks 3 and 4 went into the queue, and only tasks 5 and 6
started extra threads, because the pool grows past core size only when the queue is full. Task 7 got
`RejectedExecutionException` from the default `AbortPolicy`. With an unbounded queue, the pool never grows past its
core size at all.

**Q: In `supplyAsync(...).thenApply(...).exceptionally(e -> ...)`, what is `e`?**
A `CompletionException` whose cause is the original `IllegalArgumentException`: a failure passed down from an
earlier stage arrives wrapped. Unwrap with `e.getCause()` before checking the type. `join()` throws that same
`CompletionException`, while `get()` throws a checked `ExecutionException`.

**Q: `main` starts a virtual thread and returns. Does the virtual thread finish?**
Not necessarily. Virtual threads are always daemon threads (`isDaemon()` is `true`), and the JVM doesn't wait for
daemon threads: a virtual thread that slept for 500 ms never printed its message. Wait with `join()`, or use
`try (var executor = Executors.newVirtualThreadPerTaskExecutor())`, whose `close()` waits for its tasks.

**Q: What's wrong with `static Integer count;` and `synchronized (count) { count++; }`?**
`count++` assigns a new `Integer` object, so threads soon lock different objects and nothing is mutually excluded.
Eight threads doing 100,000 increments each ended with 441,679 to 491,088. javac warns "attempt to synchronize on an
instance of a value-based class". Lock on a dedicated `private final Object`, or use `AtomicInteger`.

## Practise it

**Practice:** Write a `transfer(from, to, amount)` method for two `Account` objects that each have their own
lock, and show how two opposite transfers can deadlock. Fix it with a lock order, then explain how `tryLock` would
fix it differently.

## References
- [Java Language Specification, chapter 17: threads and locks](https://docs.oracle.com/javase/specs/jls/se21/html/jls-17.html)
- [`java.util.concurrent` package summary (memory consistency properties)](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/package-summary.html)
- [Virtual threads (JEP 444)](https://openjdk.org/jeps/444) and [synchronize without pinning (JEP 491)](https://openjdk.org/jeps/491)
