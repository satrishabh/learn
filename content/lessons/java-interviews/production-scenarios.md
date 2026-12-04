**Baseline:** Java 21 on Linux, often in a container. **Prerequisites:** steps 9 to 11.

Senior Java interviews ask what you would **do**: "CPU is at 100%. Walk me through it." There's no single right
answer. The interviewer is checking whether you work from evidence, protect users first, and know the JDK's
tools.

## The answer framework

1. **Clarify the symptom.** What exactly is wrong, since when, and for whom? Did anything change: a deploy, a
   config change, traffic, a dependency?
2. **Mitigate.** Protect users first: roll back, scale out, shed load, or restart one instance, **after
   capturing evidence** from it.
3. **Collect evidence.** Use metrics, logs, thread dumps, heap dumps, GC logs and JFR recordings.
4. **Form and test a hypothesis** against that evidence.
5. **Fix and prevent.** Fix the code or config, and add a test, an alert or a limit so it can't happen silently
   again.

## The JDK tools to name

| Tool | Use |
|---|---|
| `jcmd <pid> Thread.print` (or `jstack`) | Thread dump: what every thread is doing, and which locks it holds or wants |
| `jcmd <pid> GC.heap_dump <file>` | Heap dump for leak analysis |
| `jcmd <pid> JFR.start duration=60s filename=rec.jfr` | Java Flight Recorder: low-overhead CPU, allocation, lock and I/O profile, safe in production |
| `-Xlog:gc*:file=gc.log` | GC logs: pause times, heap before and after each collection |
| `jcmd <pid> VM.native_memory summary` | Native memory by area (start the JVM with `-XX:NativeMemoryTracking=summary`) |
| `jstat -gcutil <pid> 1s` | GC and heap utilisation, live |

## Scenario 1: CPU at 100%

- Is it the application or the GC? GC logs or `jstat` show whether collections run back to back. That's often a
  nearly full heap, which really means a memory problem.
- If it's application code: find the hottest threads with `top -H -p <pid>` and match their thread ids to `nid=`
  in a thread dump. Since Java 18 the dump prints `nid` in decimal, the same as `top`; on Java 17 and earlier it's
  hex (`nid=0x...`), so convert the id first. Take three dumps a few seconds apart: a thread in the same
  stack every time is your loop. A JFR recording gives the same answer with less guesswork.
- Typical causes: an infinite loop, for example over a `HashMap` corrupted by concurrent writes (Java 8 removed
  the classic resize loop, but `HashMap` is still not thread-safe; use `ConcurrentHashMap`); a
  catastrophic regular expression; an inefficient algorithm meeting a larger input; a retry storm.

## Scenario 2: memory grows until `OutOfMemoryError`

- Confirm it's the heap. GC logs show old-generation usage after each full GC rising steadily. If the heap is
  stable but the container is OOMKilled, look at native memory: thread count, direct buffers, metaspace.
- Take a heap dump, before the crash or with `-XX:+HeapDumpOnOutOfMemoryError`. Open it in Eclipse MAT. The
  dominator tree shows what retains the memory, and the path to GC roots shows why it's still reachable.
- Typical causes: an unbounded cache or static map, a `ThreadLocal` in a pool, listeners never removed, an
  unbounded queue in front of a slow consumer, loading a whole table or file into memory.

## Scenario 3: requests are slow, but CPU is low

Low CPU and high latency usually means threads are **waiting**. A thread dump shows on what:
- many request threads `WAITING` in the connection pool's `getConnection`: the pool is exhausted, maybe by a slow
  query or a connection leak (HikariCP has `leakDetectionThreshold`);
- threads blocked on one lock: contention;
- threads in socket reads to another service: a slow dependency with no timeout.

Fixes: timeouts on every remote call, a correctly sized pool, a bulkhead so one slow dependency can't take every
thread, and a circuit breaker. Then fix the slow query or the leak itself.

## Scenario 4: the service hangs completely

A thread dump states `Found one Java-level deadlock` with the threads and locks involved. Fix it by imposing a
lock order, or using `tryLock` with a timeout. If there's no deadlock, look for every worker thread waiting on the
same thing, such as a full bounded queue or an exhausted pool.

## Scenario 5: slow after every deploy

The first minutes after start-up are slow because of class loading and JIT warm-up. Options: warm-up traffic
before the instance joins the load balancer (readiness probes), class data sharing (CDS) for start-up time, or
on Java 25 the AOT cache from a training run (`-XX:AOTCacheOutput=app.aot`, JEPs 483, 514 and 515), which also
stores method profiles so hot code is compiled sooner, and
enough CPU during start-up, since the JIT competes with requests for it.

## Worked example: detect a deadlock from inside the JVM

`jstack` finds deadlocks from outside. The same check is available in code through `ThreadMXBean`, which some
services expose as a health check.

Save as `DeadlockDemo.java`.

```java
import java.lang.management.ManagementFactory;
import java.lang.management.ThreadInfo;
import java.lang.management.ThreadMXBean;
import java.util.concurrent.CountDownLatch;

public class DeadlockDemo {
    public static void main(String[] args) throws Exception {
        Object accountA = new Object();
        Object accountB = new Object();
        var bothLocked = new CountDownLatch(2);

        Thread.ofPlatform().name("transfer-a-to-b").daemon()
                .start(() -> lockBoth(accountA, accountB, bothLocked));
        Thread.ofPlatform().name("transfer-b-to-a").daemon()
                .start(() -> lockBoth(accountB, accountA, bothLocked));

        ThreadMXBean threads = ManagementFactory.getThreadMXBean();
        long[] ids = null;
        for (int i = 0; i < 50 && ids == null; i++) {
            Thread.sleep(100);
            ids = threads.findDeadlockedThreads();
        }
        if (ids == null) {
            System.out.println("no deadlock found");
            return;
        }
        for (ThreadInfo info : threads.getThreadInfo(ids)) {
            System.out.println(info.getThreadName() + " waits for a lock held by " + info.getLockOwnerName());
        }
    }

    static void lockBoth(Object first, Object second, CountDownLatch bothLocked) {
        synchronized (first) {
            bothLocked.countDown();
            try {
                bothLocked.await();         // make sure each thread holds its first lock
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return;
            }
            synchronized (second) {
                System.out.println("never printed");
            }
        }
    }
}
```

Run `java DeadlockDemo.java`. Expected output, with the two lines in either order:

```text
transfer-a-to-b waits for a lock held by transfer-b-to-a
transfer-b-to-a waits for a lock held by transfer-a-to-b
```

The threads are daemon threads, so the JVM can exit even though they never finish. While it runs, try
`jcmd <pid> Thread.print` from another terminal and find the same deadlock in the dump.

## Interview questions

**Q: In a thread dump, what's the difference between `BLOCKED`, `WAITING (parking)` and `TIMED_WAITING`?**
`BLOCKED (on object monitor)` with "waiting to lock" is a thread queued for a `synchronized` block. A thread waiting
for a `ReentrantLock`, a pool or a queue shows `WAITING (parking)`, "parking to wait for" the lock's sync object.
`TIMED_WAITING (sleeping)` is `Thread.sleep`, and parking with a timeout shows as `TIMED_WAITING (parking)`. Many
threads blocked or parked on the same object address point to one contended resource.

**Q: `VM.native_memory summary` prints "Native memory tracking is not enabled". Now what?**
Native memory tracking must be switched on at start-up, with `-XX:NativeMemoryTracking=summary` (or `detail`); it
can't be enabled on a running JVM. With it on, the summary breaks committed memory into areas such as `Java Heap`,
`Thread`, `Class` and `Code`. It has a small overhead, so enable it on one instance when you're chasing a container
that is OOMKilled while the heap looks fine.

**Q: Is a regular expression like `(a+)+b` still dangerous in modern Java?**
Less than the textbooks say. On JDK 21, `(a+)+b` and `(a|aa)+b` failed in about a millisecond on 32 `a`s followed
by `!`: since Java 9, a top-level greedy loop remembers the positions where it already failed and doesn't retry them
(see the comments in `Pattern.java`). That protection is switched off when the pattern has a backreference, and it
doesn't help bounded repeats. `(a+)+\1b` took 7.6 seconds at 28 characters and 128 seconds at 32, and a
bounded repeat, `(.*a){12}`, took 11 seconds at 32. Bound the input length, simplify the pattern, and treat any
regex run on user input as a possible CPU sink.

**Q: What timeouts does `java.net.http.HttpClient` use by default?**
None. `connectTimeout()` and the request's `timeout()` are both empty, and a request to a server that accepted the
connection but never answered was still waiting after three seconds. Set `HttpClient.newBuilder().connectTimeout(...)`
and `HttpRequest.newBuilder().timeout(...)`: with a one-second request timeout, the same call failed with
`HttpTimeoutException: request timed out` after about a second.

**Q: How do you make sure you get a heap dump when production runs out of memory?**
Start the JVM with `-XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=<dir>`. On the first `OutOfMemoryError` it
printed `Dumping heap to dd\java_pid3404.hprof ...` and `Heap dump file created`. Point the path at a directory on a
volume that outlives the container and has room for a file about as large as the heap, or the dump is lost with
the pod.

**Q: CPU is high and you have a JFR recording. What's the quickest way to see the hot code?**
On JDK 21 and later, `jfr view hot-methods rec.jfr` prints the most-sampled methods; for a program spinning in one
method it showed `Hot.spin(int)` with 100% of the samples. `jfr view` has other ready-made views, such as `gc` and
`contention-by-site`, and `jfr print --events jdk.ExecutionSample` gives the raw stack samples.

## Practise it

**Practice:** Answer Scenario 3 aloud in five minutes using the framework: clarify, mitigate, evidence,
hypothesis, fix and prevent. Name the exact command you'd run at each step and what you'd expect to see.

## References
- [Java troubleshooting guide (Java 21)](https://docs.oracle.com/en/java/javase/21/troubleshoot/)
- [The `jcmd` utility](https://docs.oracle.com/en/java/javase/21/docs/specs/man/jcmd.html)
- [JDK Flight Recorder](https://docs.oracle.com/en/java/javase/21/jfapi/)
- [Native memory tracking](https://docs.oracle.com/en/java/javase/21/troubleshoot/diagnostic-tools.html#GUID-1F53A50E-86FF-491D-A023-8EC4F1D1AC77)
