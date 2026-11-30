**Baseline:** Java 21, no preview features unless explicitly stated. **Prerequisites:** Java basics, collections, exceptions, and basic OOP.

## What you will learn
Investigate a symptom with evidence before changing runtime flags.

Start with an explicit symptom: high tail latency, low throughput, CPU saturation, growing resident memory, or blocked work. Record JDK build, collector, heap limits, container CPU/memory limits, input, concurrency, and warm-up. Compare equal workloads and separate server processing time from queueing and client latency.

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

Replace PID with the local process number. Use JDK Mission Control to correlate allocation, hot methods, blocking, and GC events. Diagnostics have overhead; assess commands on a test environment first. Thread.print helps inspect platform-thread locks; use virtual-thread-aware dumps such as `Thread.dump_to_file` when investigating virtual threads.

A container budget includes heap, metaspace, code cache, thread stacks, direct buffers, GC structures, and other native memory. An explicit -Xmx fixes the heap cap; MaxRAMPercentage supplies an ergonomic percentage when an explicit maximum is absent. Do not add both expecting their limits to combine. Leave measured non-heap headroom.

## Practice and self-review
Compare a bounded cache and an intentionally retaining cache under the same load. Record the retained heap trend, request p95/p99, and process memory. Change one factor at a time and keep a results table. Use JMH for focused microbenchmarks; a stopwatch loop is vulnerable to warm-up, dead-code elimination, and allocation optimization.

## References
- [jcmd and recording options](https://docs.oracle.com/en/java/javase/21/docs/specs/man/jcmd.html)
- [GC tuning](https://docs.oracle.com/en/java/javase/21/gctuning/index.html)
- [JMH project](https://openjdk.org/projects/code-tools/jmh/)