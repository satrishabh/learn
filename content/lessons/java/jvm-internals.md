## What the JVM does

Understanding the JVM explains most production performance issues.

**Memory areas**

- **Heap**: objects; split into young (Eden + Survivor) and old generations
- **Stack**: one per thread; local variables and call frames
- **Metaspace**: class metadata

## Garbage collectors

**Garbage collectors**

| GC | Best for |
|---|---|
| G1 (default) | balanced throughput and latency |
| ZGC | very low pause times on large heaps |
| Parallel | batch throughput |

```bash
java -XX:+UseZGC -Xmx2g -XX:MaxRAMPercentage=75 -jar app.jar
```

In containers, prefer `MaxRAMPercentage` over a fixed `-Xmx` so the heap tracks the memory limit.

**Diagnose**

```bash
jcmd <pid> GC.heap_info
jcmd <pid> Thread.print        # thread dump for deadlocks
jcmd <pid> JFR.start duration=60s filename=rec.jfr
```

Open `.jfr` recordings in JDK Mission Control. Benchmark micro-optimizations with **JMH**, never with ad-hoc timing loops.