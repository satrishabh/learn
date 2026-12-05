**Baseline:** Java 21 (`ExecutorService` is `AutoCloseable` since Java 19). No preview features. **Prerequisites:**
"Threads, lifecycle and the Java Memory Model" in this topic.

## What you will learn
- Separate submitting a task from running it, with `Runnable`, `Callable`, `ExecutorService` and `Future`.
- Make task failures reach the caller, and bound how long the caller waits.
- Cancel work cooperatively, and know when cancellation cannot stop it.
- Configure a bounded `ThreadPoolExecutor` with an explicit overload policy, and shut it down cleanly.

## Tasks, executors and futures
`Runnable` produces no result; `Callable` can produce a result and throw an exception. An `ExecutorService`
schedules tasks; a `Future` represents a result or failure. `get()` can block and wraps task failures in
`ExecutionException`. A timed `get` bounds the caller's wait, not the task's lifetime.

`submit` captures a task's exception in its `Future`: if nobody calls `get()`, the failure is silent. `execute`
has no `Future`, so an exception reaches the worker thread's uncaught-exception handler instead. Never discard
submitted Futures if failures need to be reported. `invokeAll` runs a collection of tasks and returns their
Futures once all are done; `invokeAny` returns the first successful result and cancels the rest.

| Factory | Threads | Queue | Use for |
|---|---|---|---|
| `newFixedThreadPool(n)` | `n` | Unbounded `LinkedBlockingQueue` | CPU-bound work, when the input is already bounded |
| `newCachedThreadPool()` | As many as needed, idle ones expire after 60 s | None (direct hand-off) | Many short tasks; unbounded threads under load |
| `newVirtualThreadPerTaskExecutor()` | One virtual thread per task | None | Blocking I/O tasks (Java 21) |
| `newScheduledThreadPool(n)` | `n` | Delay queue | Delayed and periodic tasks |
| `newSingleThreadExecutor()` | 1 | Unbounded | Tasks that must run one at a time, in order |

## Cancellation is cooperative
`cancel(true)` requests interruption; it cannot guarantee that arbitrary work stops. A task blocked in `sleep`,
`wait`, `join` or an interruptible queue operation gets an `InterruptedException`; a task in a computation loop
must check `Thread.currentThread().isInterrupted()` itself. A blocking read on a `java.net.Socket` ignores
interruption in a platform thread; in a virtual thread (Java 21, JEP 444) the interrupt wakes it and closes the
socket. Propagate `InterruptedException` where possible. If a layer must catch it and cannot propagate, restore
interruption with `Thread.currentThread().interrupt()` and stop or return appropriately.

After `cancel`, the `Future` is done: `isCancelled()` is true and `get()` throws `CancellationException`, even if
the task is in fact still running.

## Bounded pools and overload
A fixed pool bounds worker count but its default queue can grow without bound: under overload, latency and memory
grow until the process fails. A `ThreadPoolExecutor` decides in this order for each new task: start a thread if
fewer than the core size are running; otherwise queue it; if the queue is full, start a thread up to the maximum
size; otherwise reject it. With a bounded queue, the rejection policy is your overload behavior:

| Policy | On rejection |
|---|---|
| `AbortPolicy` (default) | Throws `RejectedExecutionException` to the submitter |
| `CallerRunsPolicy` | Runs the task in the submitting thread, which slows the submitter down: simple backpressure |
| `DiscardPolicy` | Drops the task silently |
| `DiscardOldestPolicy` | Drops the oldest queued task and retries |

Decide how rejection reaches the caller: an HTTP 503 with `Retry-After` is often better than a queue that hides
the overload for minutes.

## Shutting down
`shutdown()` stops accepting tasks and lets queued ones finish. `shutdownNow()` also interrupts running tasks
and returns the queued tasks that never started. `awaitTermination(timeout)` waits for both to complete. Since
Java 19, `close()` does `shutdown()` and waits, which is why a pool in try-with-resources finishes its tasks
before the block exits; a task that ignores interruption can delay that indefinitely. One Java 21 exception: a
`newVirtualThreadPerTaskExecutor()` stops waiting for a task once its `Future` is cancelled, so `close()` returns
while a cancelled task that ignores interruption is still running. Java 25 fixed that (JDK-8347039); thread
pools such as `newFixedThreadPool` always wait.

## Worked example
Save as `FuturesDemo.java` and run it with `java FuturesDemo.java`:

```java
import java.util.List;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.CancellationException;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

public class FuturesDemo {
    public static void main(String[] args) throws Exception {
        try (ExecutorService pool = Executors.newFixedThreadPool(2)) {
            // 1. A Callable returns a value; get() waits for it.
            Future<Integer> answer = pool.submit(() -> 6 * 7);
            System.out.println("answer: " + answer.get(1, TimeUnit.SECONDS));

            // 2. A failure inside the task reaches the caller through get(), wrapped.
            Future<Integer> broken = pool.submit(() -> { throw new IllegalStateException("price service down"); });
            try {
                broken.get();
            } catch (ExecutionException e) {
                System.out.println("get() threw ExecutionException, cause: " + e.getCause().getMessage());
            }

            // 3. A timed get() bounds the wait; cancel(true) interrupts a task that responds to interruption.
            CountDownLatch sawInterrupt = new CountDownLatch(1);
            Future<?> slow = pool.submit(() -> {
                try {
                    Thread.sleep(10_000);
                } catch (InterruptedException e) {
                    sawInterrupt.countDown();            // stop: the caller no longer wants the result
                }
            });
            try {
                slow.get(100, TimeUnit.MILLISECONDS);
            } catch (TimeoutException e) {
                System.out.println("timed out waiting; cancel(true): " + slow.cancel(true));
            }
            System.out.println("task saw the interrupt: " + sawInterrupt.await(5, TimeUnit.SECONDS));
            try {
                slow.get();
            } catch (CancellationException e) {
                System.out.println("get() on a cancelled future: CancellationException");
            }

            // 4. A task that never checks for interruption keeps running after cancel(true).
            CountDownLatch finished = new CountDownLatch(1);
            Future<?> stubborn = pool.submit(() -> {
                long end = System.nanoTime() + TimeUnit.MILLISECONDS.toNanos(300);
                while (System.nanoTime() < end) { }      // busy work, no interruption checks
                finished.countDown();
            });
            Thread.sleep(50);
            stubborn.cancel(true);
            System.out.println("stubborn task ran to the end anyway: " + finished.await(5, TimeUnit.SECONDS));
        }

        // 5. A bounded pool: one worker, room for two waiting tasks, then rejection.
        CountDownLatch release = new CountDownLatch(1);
        ThreadPoolExecutor bounded = new ThreadPoolExecutor(1, 1, 0, TimeUnit.MILLISECONDS,
                new ArrayBlockingQueue<>(2), new ThreadPoolExecutor.AbortPolicy());
        int accepted = 0, rejected = 0;
        for (int i = 0; i < 4; i++) {
            try {
                bounded.execute(() -> {
                    try { release.await(); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
                });
                accepted++;
            } catch (RejectedExecutionException e) {
                rejected++;
            }
        }
        System.out.println("bounded pool accepted " + accepted + ", rejected " + rejected);

        // 6. shutdownNow interrupts the running task and hands back the ones that never started.
        List<Runnable> neverStarted = bounded.shutdownNow();
        System.out.println("shutdownNow returned " + neverStarted.size() + " queued tasks; terminated: "
                + bounded.awaitTermination(5, TimeUnit.SECONDS));
    }
}
```

Expected output:

```text
answer: 42
get() threw ExecutionException, cause: price service down
timed out waiting; cancel(true): true
task saw the interrupt: true
get() on a cancelled future: CancellationException
stubborn task ran to the end anyway: true
bounded pool accepted 3, rejected 1
shutdownNow returned 2 queued tasks; terminated: true
```

The failure in the second task reaches `main` only because `get()` was called. The sleeping task responds to
`cancel(true)` because `sleep` is interruptible; the busy loop does not, and runs to the end while its `Future`
already says it was cancelled. In the bounded pool, the first task occupies the only worker, two wait in the queue,
and the fourth is rejected; `shutdownNow` interrupts the running one and returns the two that never started.

## Practice and self-review
- Replace `AbortPolicy` with `CallerRunsPolicy` and print the thread that runs the fourth task. Why is that a form
  of backpressure?
- Make the busy loop in step 4 check `Thread.currentThread().isInterrupted()` and stop early. Show that
  `finished` is no longer counted down.
- Submit ten tasks with `submit`, one of which throws, and never call `get()`. Where does the exception go? Do the
  same with `execute`.
- Use `invokeAny` with three tasks that sleep 300, 100 and 200 ms. Which result comes back, and what happens to the
  other two?
- Explain why `newFixedThreadPool(10)` in a web server can turn a traffic spike into an `OutOfMemoryError`.

## References
- [Executors, futures and queues](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/package-summary.html)
- [ThreadPoolExecutor](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ThreadPoolExecutor.html)
- [ExecutorService](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ExecutorService.html)
