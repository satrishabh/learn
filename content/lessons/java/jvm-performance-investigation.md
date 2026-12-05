**Baseline:** Java 21 (JFR, `jcmd` and unified GC logging as in the JDK 21 tools reference). No preview features.
**Prerequisites:** "JVM deep dive: class loading, memory and JIT" and "GC deep dive: reachability, G1 and ZGC" in
this topic.

## What you will learn
- Turn a vague complaint into a symptom you can measure, and record the conditions it was measured under.
- Collect evidence with GC logs, Java Flight Recorder (JFR) and thread dumps, without guessing at flags first.
- Read the JFR events that answer "where does CPU go", "what allocates", "who waits for which lock" and "how often
  does the GC run".
- Budget container memory for everything the JVM uses, not just the heap.

## Start from a symptom
Start with an explicit symptom: high tail latency, low throughput, CPU saturation, growing resident memory, or
blocked work. Record JDK build, collector, heap limits, container CPU/memory limits, input, concurrency, and
warm-up. Compare equal workloads and separate server processing time from queueing and client latency.

Change one thing at a time and keep a results table. A change that "felt faster" in one run is not evidence.

## Evidence: GC logs, JFR and thread dumps
For a local Java 21 application, enable bounded GC logging at startup:

```text
java -Xlog:gc*:file=gc.log:time,uptime,level,tags:filecount=3,filesize=10M -jar app.jar
```

Inspect the actual process and start a short recording:

```text
jcmd -l
jcmd PID JFR.start name=baseline settings=profile duration=30s filename=baseline.jfr
jcmd PID Thread.print -l
```

Replace PID with the local process number. Use JDK Mission Control, or `jfr print --events <type> baseline.jfr`, to
correlate allocation, hot methods, blocking, and GC events. Diagnostics have overhead; assess commands on a test
environment first. `Thread.print` helps inspect platform-thread locks; for virtual threads, use
`jcmd PID Thread.dump_to_file -format=json threads.json`, which includes them.

The JFR events that answer the usual questions, with the values from the JDK's two built-in settings files
(`default`, low overhead, and `profile`, more detail):

| Question | Event | `default` / `profile` |
|---|---|---|
| Where does CPU time go? | `jdk.ExecutionSample`: stack samples of running Java threads | Every 20 ms / 10 ms |
| What allocates the most? | `jdk.ObjectAllocationSample`: throttled samples, weighted by bytes; class names are JVM descriptors, such as `[B` for `byte[]` | Up to 150 / 300 per second |
| Who waits for which lock? | `jdk.JavaMonitorEnter`: waits to enter a `synchronized` monitor | Waits over 20 ms / 10 ms |
| How often, and how long, does the GC run? | `jdk.GarbageCollection`, `jdk.GCPhasePause`; pair with the GC log | Every collection |
| Is the thread blocked on I/O? | `jdk.SocketRead`, `jdk.FileRead` | Calls over 20 ms / 10 ms |

The values are those of JDK 21. JDK 25 added rate-limited events (JDK-8351594), and its settings files record
`jdk.SocketRead` and `jdk.FileRead` calls over 1 ms, at most 100 / 300 per second, so that more than the extreme
outliers show up. Check the `.jfc` files in your JDK's `lib/jfr` directory before reading too much into a missing
event.

## Memory budgets in containers
A container budget includes heap, metaspace, code cache, thread stacks, direct buffers, GC structures, and other
native memory. An explicit `-Xmx` fixes the heap cap; `MaxRAMPercentage` supplies an ergonomic percentage when an
explicit maximum is absent. Do not add both expecting their limits to combine. Leave measured non-heap headroom:
Native Memory Tracking (`-XX:NativeMemoryTracking=summary`, then `jcmd PID VM.native_memory summary`) shows where
it goes.

## Worked example
A program can record itself with the `jdk.jfr` API, which is how this lab checks that each kind of evidence really
appears. Save as `PerfLab.java` and run it with `java PerfLab.java`:

```java
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import jdk.jfr.Recording;
import jdk.jfr.consumer.RecordedEvent;
import jdk.jfr.consumer.RecordedFrame;
import jdk.jfr.consumer.RecordingFile;

public class PerfLab {
    static final class Inventory {}                  // a named class, so the lock is easy to find in the recording
    static final Inventory INVENTORY = new Inventory();
    static volatile long sink;

    public static void main(String[] args) throws Exception {
        Path file = Files.createTempFile("perf-lab", ".jfr");
        try (Recording recording = new Recording()) {
            recording.enable("jdk.ExecutionSample").withPeriod(Duration.ofMillis(10));   // where CPU time goes
            recording.enable("jdk.JavaMonitorEnter").withThreshold(Duration.ofMillis(10)); // waits for a lock
            recording.enable("jdk.ObjectAllocationSample");                              // what is allocated
            recording.enable("jdk.GarbageCollection");                                   // each collection
            recording.start();

            hotLoop(Duration.ofMillis(500));
            churn();
            contention();

            recording.stop();
            recording.dump(file);
        }

        List<RecordedEvent> events = RecordingFile.readAllEvents(file);
        System.out.println("hot method seen in CPU samples: "
                + events.stream().filter(e -> is(e, "jdk.ExecutionSample")).anyMatch(e -> onStack(e, "hotLoop")));
        System.out.println("byte[] (JVM name [B) seen in allocation samples: "
                + events.stream().filter(e -> is(e, "jdk.ObjectAllocationSample"))
                        .anyMatch(e -> e.getClass("objectClass").getName().equals("[B")));
        System.out.println("garbage collections recorded: "
                + events.stream().anyMatch(e -> is(e, "jdk.GarbageCollection")));
        RecordedEvent wait = events.stream().filter(e -> is(e, "jdk.JavaMonitorEnter"))
                .filter(e -> e.getClass("monitorClass").getName().endsWith("Inventory")).findFirst().orElseThrow();
        System.out.println("blocked on: " + wait.getClass("monitorClass").getName()
                + ", for at least 150 ms: " + (wait.getDuration().toMillis() >= 150));
        Files.delete(file);
    }

    static boolean is(RecordedEvent e, String type) {
        return e.getEventType().getName().equals(type);
    }

    static boolean onStack(RecordedEvent e, String method) {
        if (e.getStackTrace() == null) return false;
        for (RecordedFrame f : e.getStackTrace().getFrames()) {
            if (f.getMethod().getName().equals(method)) return true;
        }
        return false;
    }

    // CPU-bound work: the profiler should find it.
    static void hotLoop(Duration length) {
        long end = System.nanoTime() + length.toNanos(), x = 0;
        while (System.nanoTime() < end) {
            for (int i = 0; i < 10_000; i++) x += i * 31L ^ (x >>> 3);
        }
        sink = x;
    }

    // Short-lived allocation: garbage for the collector.
    static void churn() {
        for (int i = 0; i < 500; i++) {
            byte[] buffer = new byte[1 << 20];
            sink += buffer.length;
        }
        System.gc();
    }

    // One thread holds a lock for 200 ms while another wants it.
    static void contention() throws InterruptedException {
        CountDownLatch locked = new CountDownLatch(1);
        Thread holder = new Thread(() -> {
            synchronized (INVENTORY) {
                locked.countDown();
                sleep(200);
            }
        });
        holder.start();
        locked.await();                                  // the holder has the lock now
        synchronized (INVENTORY) { sink++; }             // so this waits about 200 ms
        holder.join();
    }

    static void sleep(long ms) {
        try {
            Thread.sleep(ms);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }
}
```

Expected output:

```text
hot method seen in CPU samples: true
byte[] (JVM name [B) seen in allocation samples: true
garbage collections recorded: true
blocked on: PerfLab$Inventory, for at least 150 ms: true
```

The recording caught the busy loop in its CPU samples, the 500 one-MiB arrays in its allocation samples, the
collections they caused, and the 200 ms the main thread spent waiting for the `Inventory` lock. The program checks
facts, not counts: how many samples land in `hotLoop` depends on the machine. With `jcmd PID JFR.start` you get
the same events from a running service without changing its code.

## Practice and self-review
- Compare a bounded cache and an intentionally retaining cache under the same load. Record the retained heap trend,
  request p95/p99, and process memory. Change one factor at a time and keep a results table.
- Use JMH for focused microbenchmarks; a stopwatch loop is vulnerable to warm-up, dead-code elimination, and
  allocation optimization. Write one JMH benchmark and one stopwatch loop for the same method and explain the gap.
- Change `PerfLab` to dump the recording to a fixed file, then run `jfr summary` and
  `jfr print --events jdk.JavaMonitorEnter` on it. Which thread waited, and where?
- Lower the lock wait to 5 ms. Why does the `jdk.JavaMonitorEnter` event disappear, and how would you catch it?
- A service in a 2 GB container is killed by the OOM killer, but heap usage never passes 1.2 GB. List four places to
  look and the command that shows each.

## References
- [jcmd and recording options](https://docs.oracle.com/en/java/javase/21/docs/specs/man/jcmd.html)
- [GC tuning](https://docs.oracle.com/en/java/javase/21/gctuning/index.html)
- [JMH project](https://openjdk.org/projects/code-tools/jmh/)
- [The jfr tool](https://docs.oracle.com/en/java/javase/21/docs/specs/man/jfr.html)
- [jdk.jfr API](https://docs.oracle.com/en/java/javase/21/docs/api/jdk.jfr/jdk/jfr/package-summary.html)
