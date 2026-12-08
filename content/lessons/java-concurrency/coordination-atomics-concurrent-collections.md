**Baseline:** Java 21 (`java.util.concurrent` as documented for Java 21; `ExecutorService` is `AutoCloseable`
since Java 19). No preview features. **Prerequisites:** Java basics, collections, exceptions, and "Threads,
lifecycle and the Java Memory Model" in this topic.

## What you will learn
- Use an atomic variable or `LongAdder` for a single value that many threads update, and know which one to pick.
- Make a check-then-act on a `ConcurrentHashMap` a single atomic call (`putIfAbsent`, `computeIfAbsent`,
  `merge`), and see where a concurrent collection stops protecting you.
- Connect producers and consumers with a bounded `BlockingQueue`, with backpressure and a shutdown that cannot
  hang.
- Choose between `Semaphore`, `CountDownLatch`, `CyclicBarrier` and `Phaser` by the lifecycle you need.

## Atomic variables: one value, many threads
`count++` on a shared `int` is three steps (read, add, write). Two threads can read the same value, and one
increment is lost. `AtomicInteger.incrementAndGet()` makes the whole update one atomic step, built on
compare-and-set (CAS): write the new value only if the current value is still the one read, otherwise retry.

`updateAndGet` and `accumulateAndGet` run your function inside that retry loop, so under contention the function
can run more than once. Keep it short and free of side effects: computing `Math.min(v, cap)` is fine; sending an
email or charging a card is not.

`LongAdder` spreads updates over several cells when threads contend, so heavily updated counters (request
counts, metrics) scale better than one `AtomicLong`. The price: `sum()` adds the cells up without locking, so it
is not an atomic snapshot while updates are in flight. It is right for statistics, wrong for an invariant such as
"never lend more than 3 copies".

## Concurrent collections: atomic per key, not per business rule
`ConcurrentHashMap` makes each of its own operations thread-safe, but two calls in a row are not one operation.
`if (!map.containsKey(k)) map.put(k, v)` is a race: two threads can both see the key missing. Use the single
call that does both:

| Need | Call |
|---|---|
| Insert only if absent | `putIfAbsent(k, v)` (returns `null` if this call inserted) |
| Create a value once per key | `computeIfAbsent(k, key -> new ...)` |
| Combine with what is there (counts, totals) | `merge(k, 1, Integer::sum)` |
| Any per-key transition | `compute(k, (key, old) -> ...)` |

The functions run while the map holds a lock on that part of the table, so other updates may wait: keep them
short and never call out to other systems from them. `ConcurrentHashMap` rejects `null` keys and values, and its
iterators are weakly consistent: they never throw `ConcurrentModificationException`, but may or may not show
updates made during the iteration.

A rule across several keys ("a member holds at most two books in total") is not protected by any single map
call. It needs a lock, a single owner thread, or a database transaction. For a read-mostly list, such as
listeners, `CopyOnWriteArrayList` copies the array on every write and gives each iterator a snapshot.

## Blocking queues and backpressure
A `BlockingQueue` hands work from producers to consumers. A bounded one, such as `ArrayBlockingQueue(capacity)`,
applies backpressure: `put` blocks while the queue is full, so a fast producer slows down instead of filling
memory. `offer(e, timeout, unit)` gives up after a while instead, and `take` blocks while the queue is empty.

Shutdown needs a protocol. A common one: after the producers finish, put one stop signal (a "poison pill") per
consumer. Put them in a `finally`, so a producer failure cannot leave consumers blocked in `take` forever, and
call `Future.get()` on each producer, so its exception is not silently lost.

## Coordinators: pick by lifecycle
| Tool | What it does | Reusable |
|---|---|---|
| `Semaphore(n)` | At most `n` holders at once: connections, rate-limited APIs. `release()` in `finally` | Yes |
| `CountDownLatch(n)` | Threads wait until `countDown()` was called `n` times: a start gate or "all done" | No, one-shot |
| `CyclicBarrier(n)` | `n` threads wait for each other at a point, then all continue; repeats each round | Yes |
| `Phaser` | Like a barrier, but parties can register and leave between phases | Yes |

Since Java 19 an `ExecutorService` can be used in try-with-resources: `close()` waits for submitted tasks to finish.
The worked example relies on that, with fixed thread pools, which always wait.

## Worked example
Save as `CoordinationDemo.java` and run it with `java CoordinationDemo.java`. Every line prints a fact that
holds on every run, however the threads interleave:

```java
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Future;
import java.util.concurrent.Executors;
import java.util.concurrent.Semaphore;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.LongAdder;

public class CoordinationDemo {
    static final int THREADS = 4, INCREMENTS = 100_000;

    public static void main(String[] args) throws Exception {
        counters();
        reservations();
        jobQueue();
        limitedResource();
    }

    // 1. One value updated by many threads.
    static void counters() {
        AtomicInteger atomic = new AtomicInteger();
        LongAdder adder = new LongAdder();
        try (ExecutorService pool = Executors.newFixedThreadPool(THREADS)) {
            for (int t = 0; t < THREADS; t++) {
                pool.submit(() -> {
                    for (int i = 0; i < INCREMENTS; i++) {
                        atomic.incrementAndGet();
                        adder.increment();
                    }
                });
            }
        }   // close() waits for every task
        System.out.println("AtomicInteger: " + atomic.get() + ", LongAdder sum: " + adder.sum());
        // A compare-and-set loop: the function may run more than once, so it must have no side effects.
        int capped = atomic.updateAndGet(v -> Math.min(v, 250_000));
        System.out.println("after updateAndGet(cap 250000): " + capped);
    }

    // 2. Eight threads race to reserve the same book; a start gate releases them together.
    static void reservations() throws InterruptedException {
        Map<String, String> holders = new ConcurrentHashMap<>();
        AtomicInteger winners = new AtomicInteger();
        CountDownLatch start = new CountDownLatch(1);
        try (ExecutorService pool = Executors.newFixedThreadPool(8)) {
            for (int m = 1; m <= 8; m++) {
                String member = "member-" + m;
                pool.submit(() -> {
                    start.await();
                    // Check and act in one atomic step: null means this thread's value went in.
                    if (holders.putIfAbsent("book-42", member) == null) winners.incrementAndGet();
                    return null;
                });
            }
            start.countDown();
        }
        System.out.println("book-42 reservations: " + winners.get() + ", map size " + holders.size());

        Map<String, Integer> loans = new ConcurrentHashMap<>();
        try (ExecutorService pool = Executors.newFixedThreadPool(THREADS)) {
            for (int t = 0; t < THREADS; t++) {
                pool.submit(() -> {
                    for (String isbn : List.of("java", "kafka", "java")) loans.merge(isbn, 1, Integer::sum);
                });
            }
        }
        System.out.println("loans per book: java=" + loans.get("java") + ", kafka=" + loans.get("kafka"));
    }

    // 3. Two producers, three consumers, a queue of two: producers block while it is full.
    static void jobQueue() throws Exception {
        final String done = "DONE";                              // one stop signal per consumer
        BlockingQueue<String> queue = new ArrayBlockingQueue<>(2);
        Set<String> processed = ConcurrentHashMap.newKeySet();
        AtomicInteger duplicates = new AtomicInteger();
        int consumers = 3;
        try (ExecutorService pool = Executors.newFixedThreadPool(5)) {
            List<Future<?>> producers = new ArrayList<>();
            for (String p : List.of("a", "b")) {
                producers.add(pool.submit(() -> {
                    for (int i = 1; i <= 5; i++) queue.put(p + i);   // blocks when the queue is full
                    return null;
                }));
            }
            for (int c = 0; c < consumers; c++) {
                pool.submit(() -> {
                    for (String job = queue.take(); !job.equals(done); job = queue.take()) {
                        if (!processed.add(job)) duplicates.incrementAndGet();
                    }
                    return null;
                });
            }
            try {
                for (var p : producers) p.get();                 // rethrows a producer's failure
            } finally {
                for (int c = 0; c < consumers; c++) queue.put(done);   // even on failure: no consumer waits forever
            }
        }
        System.out.println("jobs processed: " + processed.size() + ", duplicates " + duplicates.get()
                + ", left in queue " + queue.size());
    }

    // 4. Six tasks, but at most two may use the scarce resource at once.
    static void limitedResource() {
        Semaphore permits = new Semaphore(2);
        AtomicInteger inUse = new AtomicInteger(), peak = new AtomicInteger();
        try (ExecutorService pool = Executors.newFixedThreadPool(6)) {
            for (int t = 0; t < 6; t++) {
                pool.submit(() -> {
                    permits.acquire();
                    try {
                        peak.accumulateAndGet(inUse.incrementAndGet(), Math::max);
                        Thread.sleep(20);
                    } finally {
                        inUse.decrementAndGet();
                        permits.release();                       // always, or a permit leaks
                    }
                    return null;
                });
            }
        }
        System.out.println("peak concurrent users <= 2: " + (peak.get() <= 2));
    }
}
```

Expected output:

```text
AtomicInteger: 400000, LongAdder sum: 400000
after updateAndGet(cap 250000): 250000
book-42 reservations: 1, map size 1
loans per book: java=8, kafka=4
jobs processed: 10, duplicates 0, left in queue 0
peak concurrent users <= 2: true
```

`LongAdder.sum()` is exact here because every task has finished when it is read. Exactly one of the eight
members gets `book-42`, because `putIfAbsent` checks and inserts in one step. `merge` counts 4 threads times 2
`java` loans without losing one. The producers block whenever two jobs are waiting, yet all ten jobs are
processed once and the consumers stop on their stop signals. The semaphore keeps the peak at two.

## Practice and self-review
- Replace `atomic.incrementAndGet()` with `plainInt++` on a `static int` and run it a few times. Explain the
  total you see.
- Rewrite the reservation with `containsKey` followed by `put`, add `Thread.sleep(1)` between them, and count
  the winners. Then explain why `putIfAbsent` cannot have this problem.
- Make producer `b` throw after its third job. Check that the program still ends, and that the exception reaches
  `main`. What happens if you move the stop signals out of the `finally`?
- Add the rule "a member holds at most two books in total" across all books. Which part of this lesson's toolkit
  is enough, and which is not?
- Replace the `CountDownLatch` start gate with a `CyclicBarrier(8)`. What changes if the race runs in rounds?

## References
- [Concurrency utilities](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/package-summary.html)
- [ConcurrentHashMap](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ConcurrentHashMap.html)
- [LongAdder](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/atomic/LongAdder.html)
- [BlockingQueue](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/BlockingQueue.html)
