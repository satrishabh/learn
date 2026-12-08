**Baseline:** Java 21 (`java.util.concurrent.locks` as documented for Java 21). No preview features.
**Prerequisites:** "Threads, lifecycle and the Java Memory Model" in this topic.

## What you will learn
- Choose between `synchronized`, `ReentrantLock`, read-write locks and `StampedLock`.
- Use a `Condition` to wait for a state change correctly.
- Explain how a deadlock forms, prevent it with lock ordering or timeouts, and find one in a running JVM.

## synchronized or ReentrantLock
Both give mutual exclusion and the same memory visibility: unlocking happens-before the next lock of the same
lock. Both are reentrant: a thread that holds the lock can take it again.

| Need | `synchronized` | `ReentrantLock` |
|---|---|---|
| Plain mutual exclusion | Yes, and the lock is released automatically, even on an exception | Yes, but `unlock()` must be in `finally` |
| Give up after a timeout | No | `tryLock(timeout, unit)` |
| Stop waiting when interrupted | No | `lockInterruptibly()` |
| Several wait conditions on one lock | One (`wait`/`notifyAll`) | Any number of `Condition` objects |
| Fairness | No | `new ReentrantLock(true)`: longest waiter first, at a throughput cost |

Use `synchronized` by default for straightforward mutual exclusion. Reach for `ReentrantLock` when you need one
of the rows above. With it, call `lock()` *before* `try`, and `unlock()` in `finally`: if `lock()` were inside the
`try` and failed, `finally` would unlock a lock the thread does not hold.

## Conditions
A `Condition` lets a thread wait, while holding the lock, until some state is true: "the queue is not empty". Call
`await()` only while holding the lock; it releases the lock while waiting and takes it back before returning. A
wakeup does not prove the state holds (another thread may have changed it first, or the wakeup may be spurious),
so always wait in a loop: `while (queue.isEmpty()) notEmpty.await();`. The thread that changes the state calls
`signal()` or `signalAll()` while holding the same lock.

## Read-write and stamped locks
`ReentrantReadWriteLock` lets many readers in at once, or one writer alone. It only helps when reads dominate and
critical sections are long enough for the extra bookkeeping to pay off: measure. A writer may downgrade to a read
lock (take the read lock, then release the write lock), but a reader cannot upgrade. The write lock waits until
every read lock is released, including the caller's own, so even a single thread that calls `writeLock().lock()`
while holding the read lock waits forever.

`StampedLock` adds optimistic reads: `tryOptimisticRead()` returns a stamp without locking, you read the fields,
and `validate(stamp)` tells you whether a writer interfered; if it did, fall back to a real read lock. It is not
reentrant and has no `Condition`, so keep it for small, hot, read-mostly data.

## Deadlocks
A deadlock needs four things at once: mutual exclusion, holding one lock while waiting for another, no way to take
a lock away, and a cycle of waiting threads. The classic cycle is two transfers in opposite directions, each
holding its source account and waiting for the destination. Break one of the four conditions:

- **One global lock order.** Always lock accounts in id order, whatever the transfer direction. No cycle can form.
- **Timeouts.** `tryLock(timeout, unit)` gives up and lets the caller release what it holds, back off and retry, or
  report an error.
- **Less holding.** Keep critical sections short and never call unknown code (listeners, remote calls, logging
  frameworks with their own locks) while holding a lock.

A deadlocked JVM does not crash: the threads just stop. `jcmd PID Thread.print` (or `jstack PID`) ends with "Found
one Java-level deadlock" and the threads and locks involved, and `ThreadMXBean.findDeadlockedThreads()` reports
the same from inside the process, for monitors and `java.util.concurrent` locks alike. Related failures to name in
an interview: *livelock* (threads keep reacting to each other and make no progress, such as two `tryLock` loops
that back off in step) and *starvation* (a thread never gets the lock, such as under unfair locking with heavy
contention).

In Java 21, a virtual thread that blocks while holding a `synchronized` monitor pins its carrier thread; for long
waits there, prefer `ReentrantLock`. JDK 24 removed this limitation (JEP 491).

## Worked example
Save as `LockDemo.java` and run it with `java LockDemo.java`:

```java
import java.lang.management.ManagementFactory;
import java.lang.management.ThreadInfo;
import java.lang.management.ThreadMXBean;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.locks.ReentrantLock;

public class LockDemo {
    static final class Account {
        final int id;
        final ReentrantLock lock = new ReentrantLock();
        int balance;
        Account(int id, int balance) { this.id = id; this.balance = balance; }
    }

    // 1. Check and update under one lock: the check cannot go stale.
    static boolean withdraw(Account a, int amount) {
        a.lock.lock();
        try {
            if (a.balance < amount) return false;
            a.balance -= amount;
            return true;
        } finally {
            a.lock.unlock();                       // in finally, and only after lock() succeeded
        }
    }

    // 2. Always lock the lower id first: every thread uses the same order, so no cycle can form.
    static void transferOrdered(Account from, Account to, int amount) {
        Account first = from.id < to.id ? from : to, second = first == from ? to : from;
        first.lock.lock();
        try {
            second.lock.lock();
            try {
                from.balance -= amount;
                to.balance += amount;
            } finally {
                second.lock.unlock();
            }
        } finally {
            first.lock.unlock();
        }
    }

    public static void main(String[] args) throws Exception {
        Account shared = new Account(1, 100);
        AtomicInteger successes = new AtomicInteger();
        try (ExecutorService pool = Executors.newFixedThreadPool(10)) {
            for (int i = 0; i < 10; i++) pool.submit(() -> { if (withdraw(shared, 30)) successes.incrementAndGet(); });
        }
        System.out.println("10 withdrawals of 30 from 100: " + successes.get() + " succeed, balance " + shared.balance);

        deadlock();

        // 3. tryLock with a timeout: give up and report instead of waiting forever.
        Account x = new Account(10, 100), y = new Account(11, 100);
        CountDownLatch held = new CountDownLatch(1), done = new CountDownLatch(1);
        Thread other = new Thread(() -> {
            y.lock.lock();
            try { held.countDown(); done.await(); } catch (InterruptedException e) { } finally { y.lock.unlock(); }
        });
        other.start();
        held.await();
        x.lock.lock();
        try {
            boolean got = y.lock.tryLock(100, TimeUnit.MILLISECONDS);
            System.out.println("tryLock on a held lock after 100 ms: " + got);
            if (got) y.lock.unlock();
        } finally {
            x.lock.unlock();
            done.countDown();
        }
        other.join();

        // 4. Opposite transfers with a fixed lock order: no deadlock, and no money appears or vanishes.
        Account a = new Account(1, 100), b = new Account(2, 100);
        try (ExecutorService pool = Executors.newFixedThreadPool(4)) {
            for (int i = 0; i < 1_000; i++) {
                pool.submit(() -> transferOrdered(a, b, 1));
                pool.submit(() -> transferOrdered(b, a, 1));
            }
        }
        System.out.println("after 2,000 opposite transfers: a=" + a.balance + ", b=" + b.balance);
    }

    // Two threads take the same two monitors in opposite orders, then the JVM is asked to find the cycle.
    static void deadlock() throws InterruptedException {
        Object left = new Object(), right = new Object();
        CountDownLatch bothHoldOne = new CountDownLatch(2);
        Runnable leftFirst = () -> { synchronized (left) { arrive(bothHoldOne); synchronized (right) { } } };
        Runnable rightFirst = () -> { synchronized (right) { arrive(bothHoldOne); synchronized (left) { } } };
        for (Runnable r : new Runnable[] {leftFirst, rightFirst}) {
            Thread t = new Thread(r);
            t.setDaemon(true);                     // they never finish: let the JVM exit without them
            t.start();
        }
        ThreadMXBean threads = ManagementFactory.getThreadMXBean();
        long[] ids;
        while ((ids = threads.findDeadlockedThreads()) == null) Thread.sleep(10);
        System.out.println("deadlocked threads found by the JVM: " + ids.length);
        for (ThreadInfo info : threads.getThreadInfo(ids)) {
            System.out.println("  waits for a " + info.getLockInfo().getClassName() + " held by another deadlocked thread: "
                    + java.util.Arrays.stream(ids).anyMatch(id -> id == info.getLockOwnerId()));
        }
    }

    static void arrive(CountDownLatch latch) {
        latch.countDown();
        try { latch.await(); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    }
}
```

Expected output:

```text
10 withdrawals of 30 from 100: 3 succeed, balance 10
deadlocked threads found by the JVM: 2
  waits for a java.lang.Object held by another deadlocked thread: true
  waits for a java.lang.Object held by another deadlocked thread: true
tryLock on a held lock after 100 ms: false
after 2,000 opposite transfers: a=100, b=100
```

Exactly three withdrawals of 30 fit in 100, however the ten threads interleave, because the balance check and
the update happen under one lock. The two daemon threads really deadlock: each holds one monitor and waits for the
other's, and the JVM reports the cycle. `tryLock` gives up after 100 ms instead of joining such a cycle. With
one lock order, 2,000 transfers in opposite directions finish, and the total is still 200.

## Practice and self-review
- Change `transferOrdered` to lock `from` first, then `to`, and run it a few times. What happens, and how
  would you prove it with `jcmd`?
- Write a bounded buffer with one `ReentrantLock` and two `Condition`s, `notFull` and `notEmpty`. Explain why
  each `await()` is in a `while` loop, and why `signal` must be called while holding the lock.
- Replace the transfer lock order with `tryLock` on both accounts and a random back-off. Under heavy contention,
  can it livelock? What does the random back-off change?
- Protect a read-mostly price table with `StampedLock` optimistic reads, and write the fallback to a read lock.
- Explain to an interviewer why `new ReentrantLock(true)` does not make the operating system schedule threads
  fairly, and what it costs.

## References
- [Locking API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/locks/package-summary.html)
- [ReentrantLock](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/locks/ReentrantLock.html)
- [StampedLock](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/locks/StampedLock.html)
- [ThreadMXBean.findDeadlockedThreads](https://docs.oracle.com/en/java/javase/21/docs/api/java.management/java/lang/management/ThreadMXBean.html)
