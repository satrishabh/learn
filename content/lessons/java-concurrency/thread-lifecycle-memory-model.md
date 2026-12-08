**Baseline:** Java 21 (virtual threads final since Java 21, JEP 444), Java Language Specification chapter 17. No
preview features. **Prerequisites:** Java basics, collections, exceptions, and basic OOP.

## What you will learn
- Start threads correctly, and read a thread's state as the JVM reports it.
- Stop a thread cooperatively with interruption, and keep the interrupt status when you catch
  `InterruptedException`.
- Separate the three questions of shared memory: atomicity, visibility and ordering.
- Use the happens-before rules (locks, `volatile`, `start`, `join`) to prove that a read sees a write.
- Know what changed with virtual threads in Java 21.

## Threads and their states
A platform thread is a Java object backed by an operating-system thread. `new Thread(task)` creates it in state
`NEW`; `start()` asks the OS to run `task.run()` on the new thread. Calling `run()` yourself is an ordinary method
call on the current thread: nothing runs in parallel.

| State | Meaning |
|---|---|
| `NEW` | Created, `start()` not called yet |
| `RUNNABLE` | Running, or ready to run and waiting for a CPU. A thread blocked in native I/O is often reported as `RUNNABLE` too |
| `BLOCKED` | Waiting to enter a `synchronized` block whose monitor another thread holds |
| `WAITING` | Waiting with no time limit: `Object.wait()`, `join()`, `LockSupport.park()` |
| `TIMED_WAITING` | The same with a time limit, or `Thread.sleep(ms)` |
| `TERMINATED` | `run()` returned or threw |

How a thread moves between them:

```mermaid
stateDiagram-v2
    accTitle: Java thread states and the calls that move a thread between them
    accDescr: NEW goes to RUNNABLE on start. RUNNABLE goes to BLOCKED when another thread holds the monitor, to WAITING on wait, join or park, to TIMED_WAITING on the timed versions or sleep, and to TERMINATED when run ends. A thread woken from wait shows BLOCKED until it takes the monitor back.
    [*] --> NEW
    NEW --> RUNNABLE: start()
    RUNNABLE --> BLOCKED: lock busy
    BLOCKED --> RUNNABLE: lock taken
    RUNNABLE --> WAITING: wait(), join(), park()
    WAITING --> RUNNABLE: unpark(), join ends
    WAITING --> BLOCKED: notified, lock busy
    RUNNABLE --> TIMED_WAITING: sleep(ms), timed wait
    TIMED_WAITING --> RUNNABLE: time up, interrupt
    TIMED_WAITING --> BLOCKED: notified, lock busy
    RUNNABLE --> TERMINATED: run() ends
    TERMINATED --> [*]
```

A thread woken by `notify()` cannot return from `wait()` until it holds the monitor again; while the notifying
thread still holds it, `getState()` reports `BLOCKED`, not `RUNNABLE`.

`getState()` is a snapshot for monitoring and debugging: by the time you act on it, the thread may have moved on.
Never use it to coordinate threads.

`Object.wait()` must be called while holding the object's monitor, releases it while waiting, and can return
without a `notify` (a spurious wakeup). So always wait in a loop on a condition, `while (!ready) lock.wait();`,
and set the condition before `notifyAll()`, both under the same lock.

## Interruption: asking a thread to stop
Java has no safe way to force a thread to stop. `t.interrupt()` sets the thread's interrupt status. Blocking
methods such as `sleep`, `wait` and `join` respond by throwing `InterruptedException` and clearing the status;
a loop doing plain computation must check `Thread.currentThread().isInterrupted()` itself.

When you catch `InterruptedException` and cannot rethrow it, restore the status with
`Thread.currentThread().interrupt()`, so that code further up can still see the request. Swallowing it hides a
shutdown request.

## Atomicity, visibility and ordering
Three separate questions, each with its own failure:

- **Atomicity:** can another thread run in the middle of an operation? `count++` reads, adds and writes, so two
  threads can both read 5 and both write 6. Writes to non-`volatile` `long` and `double` fields may even be split
  in two halves (JLS 17.7).
- **Visibility:** when does another thread see a write? Without synchronization, possibly never: the JIT may keep
  a field in a register and hoist the read out of a loop, so `while (!stop)` on a plain field can spin forever.
- **Ordering:** in which order does another thread see writes? The compiler and CPU may reorder independent
  writes; another thread can see the second write before the first.

## Happens-before: what you can rely on
The Java Memory Model guarantees that a read sees a write if the write *happens-before* the read. The rules you
will use most (JLS 17.4.5):

- Within one thread, each action happens-before the later ones in program order.
- Unlocking a monitor happens-before every later lock of the same monitor (`synchronized`, and `Lock` objects
  behave the same).
- A write to a `volatile` field happens-before every later read of that field.
- `t.start()` happens-before every action in `t`.
- Every action in `t` happens-before another thread's return from `t.join()`.
- Happens-before is transitive: everything written before a `volatile` write is visible after a read that sees it.

A `volatile` field fixes visibility and ordering for that field, which makes it right for a stop flag or a
published reference. It does not make `count++` atomic: use a lock or an `AtomicInteger`. `Thread.sleep` creates no
happens-before at all: a test that "waits long enough" proves nothing. Final fields of an object are safely visible
to other threads once its constructor finishes, as long as `this` did not escape during construction; this is why
immutable objects can be shared freely.

## Virtual threads (Java 21)
A virtual thread is a `Thread` that the JVM schedules onto a small pool of platform threads (carriers). When it
blocks on I/O or a lock from `java.util.concurrent`, it unmounts and the carrier runs another one, so a server can
run a virtual thread per request, even millions of them. Create them with `Thread.ofVirtual().start(task)` or
`Executors.newVirtualThreadPerTaskExecutor()`. The memory model and every rule above are the same. In Java 21 a
virtual thread that blocks inside `synchronized` pins its carrier; Java 24 removed that limitation (JEP 491). Do not
pool virtual threads: create one per task, and limit access to scarce resources with a `Semaphore` instead.

## Worked example
Save as `ThreadsDemo.java` and run it with `java ThreadsDemo.java`. It prints only what the JVM guarantees, so
the output is the same on every run:

```java
import java.util.concurrent.atomic.AtomicInteger;

public class ThreadsDemo {
    static volatile boolean stop;          // volatile: the worker is guaranteed to see the write
    static int result;                     // plain field: made visible by join(), not by volatile

    public static void main(String[] args) throws Exception {
        // 1. start() runs the code on a new thread; run() is an ordinary call on this one.
        Runnable whoAmI = () -> System.out.println("running on " + Thread.currentThread().getName());
        Thread worker = new Thread(whoAmI, "worker-1");
        worker.run();
        worker.start();
        worker.join();

        // 2. Lifecycle states, each observed by waiting until the thread reaches it.
        Object lock = new Object();
        Thread blocked = new Thread(() -> { synchronized (lock) { } }, "blocked");
        System.out.println("before start: " + blocked.getState());
        synchronized (lock) {                      // main holds the monitor, so the thread must wait for it
            blocked.start();
            awaitState(blocked, Thread.State.BLOCKED);
            System.out.println("waiting for the lock: " + blocked.getState());
        }
        blocked.join();
        System.out.println("after join: " + blocked.getState());

        boolean[] ready = {false};                 // the condition, guarded by lock
        Thread waiting = new Thread(() -> {
            synchronized (lock) {
                try {
                    while (!ready[0]) lock.wait(); // always in a loop: wait() can wake without a notify
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                }
            }
        });
        waiting.start();
        awaitState(waiting, Thread.State.WAITING);  // wait() released the monitor
        System.out.println("inside wait(): " + waiting.getState());
        synchronized (lock) { ready[0] = true; lock.notifyAll(); }
        waiting.join();

        Thread sleeper = new Thread(() -> {
            try {
                Thread.sleep(60_000);
            } catch (InterruptedException e) {
                System.out.println("sleeper interrupted, flag now " + Thread.currentThread().isInterrupted());
            }
        });
        sleeper.start();
        awaitState(sleeper, Thread.State.TIMED_WAITING);
        System.out.println("inside sleep(): " + sleeper.getState());
        sleeper.interrupt();                       // a request: the sleep ends with InterruptedException
        sleeper.join();

        // 3. A volatile stop flag: visibility without locking.
        Thread spinner = new Thread(() -> {
            while (!stop) Thread.onSpinWait();     // reads the volatile field on every pass
        });
        spinner.start();
        Thread.sleep(50);
        stop = true;
        spinner.join(5_000);
        System.out.println("spinner saw the volatile flag: " + !spinner.isAlive());

        // 4. Two workers, 10,000 increments each, with two kinds of coordination.
        Object counterLock = new Object();
        int[] synced = {0};
        AtomicInteger atomic = new AtomicInteger();
        Runnable increments = () -> {
            for (int i = 0; i < 10_000; i++) {
                synchronized (counterLock) { synced[0]++; }
                atomic.incrementAndGet();
            }
        };
        Thread a = new Thread(increments), b = new Thread(increments);
        a.start(); b.start();
        a.join(); b.join();                        // join: every write by a and b is visible below
        System.out.println("synchronized: " + synced[0] + ", AtomicInteger: " + atomic.get());

        // 5. Everything a thread wrote before it ended is visible after join(), even a plain field.
        Thread producer = new Thread(() -> result = 42);
        producer.start();
        producer.join();
        System.out.println("plain field after join: " + result);

        // 6. Java 21: virtual threads are cheap threads scheduled by the JVM onto a few platform threads.
        Thread virtual = Thread.ofVirtual().start(() -> { });
        virtual.join();
        System.out.println("virtual: " + virtual.isVirtual() + ", worker-1 virtual: " + worker.isVirtual());
    }

    /** Polls until the thread is in the given state: when exactly that happens depends on the scheduler. */
    static void awaitState(Thread t, Thread.State state) throws InterruptedException {
        while (t.getState() != state) Thread.sleep(1);
    }
}
```

Expected output:

```text
running on main
running on worker-1
before start: NEW
waiting for the lock: BLOCKED
after join: TERMINATED
inside wait(): WAITING
inside sleep(): TIMED_WAITING
sleeper interrupted, flag now false
spinner saw the volatile flag: true
synchronized: 20000, AtomicInteger: 20000
plain field after join: 42
virtual: true, worker-1 virtual: false
```

`worker.run()` printed `main`: no new thread. The `BLOCKED` thread waits for the monitor that `main` holds;
the `WAITING` one released the monitor inside `wait()`. The interrupted sleep throws, and the status is already
cleared when the handler runs. The spinner stops because `stop` is `volatile`. Both counters reach 20,000
because each increment is protected, and the reads come after `join()`. `result` is a plain field, yet
`main` sees 42: everything the producer did happens-before `join()` returns.

## Practice and self-review
- Remove `volatile` from `stop` and run the program several times. The JLS allows the spinner never to stop,
  so a run that ends proves nothing. Which happens-before rule does the `volatile` provide?
- Add a plain `int` counter to the increment loop, unprotected. Run it several times and explain the totals.
  Then make it `volatile`: why is it still wrong?
- Replace `while (!ready[0]) lock.wait();` with a single `lock.wait()`, and call `notifyAll()` before the
  waiting thread starts. What happens, and how does the loop prevent it?
- In the sleeper, catch `InterruptedException` and restore the status. Print `isInterrupted()` again.
- Start 10,000 virtual threads that each sleep 100 ms, then the same with platform threads. Compare the time
  and the memory each uses.

## References
- [Concurrency API and memory consistency](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/package-summary.html)
- [JLS chapter 17: threads and locks](https://docs.oracle.com/javase/specs/jls/se21/html/jls-17.html)
- [Thread.State](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Thread.State.html)
- [JEP 444: Virtual Threads](https://openjdk.org/jeps/444)
- [JEP 491: Synchronize Virtual Threads without Pinning](https://openjdk.org/jeps/491)
