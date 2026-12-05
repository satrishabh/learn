**Baseline:** statuses as of 3 December 2026: JDK 25 (the current long-term-support release), JDK 27 (the
current feature release, GA 15 September 2026) and JDK 28 (in Rampdown Phase One since 3 December 2026, so its features are fixed; GA planned for 9 March 2027). The worked
example runs on Java 21. **Prerequisites:** the Java Interviews track, step 9 (concurrency), and the Java Versions
Interviews track.

"Why would you build an AI service in Java and not Python?" is now a standard question in Java AI loops. A strong
answer is specific about what changed in Java, honest about where other languages win, and tied to the workload.

## What changed in Java, and its status

Interviewers notice when a candidate calls a preview feature "final". Check each status on its JEP page.

| Area | JEPs | Status as of December 2026 |
|---|---|---|
| Virtual threads | 444 (JDK 21), 491 (JDK 24) | Final. JEP 491 stops `synchronized` from pinning a virtual thread to its carrier |
| Scoped values | 506 (JDK 25) | Final |
| Structured concurrency | 505, 525, 533 (previews in 25, 26, 27); 543 | Still a preview API in JDK 27. JEP 543, integrated for JDK 28, makes it final without further change |
| Leyden: the AOT cache | 483 (24), 514 and 515 (25), 516 (26), 544 | Final: class loading and linking, one-step `-XX:AOTCacheOutput`, method profiles, and use with any GC including ZGC. JEP 544 (compiled code in the cache) is integrated for JDK 28 |
| Compact object headers | 450 (24), 519 (25), 534 (27) | Experimental in 24, a product option in 25, the default in 27. Headers shrink from 96 to 64 bits on 64-bit platforms |
| Garbage collectors | 439 (21), 474 (23), 490 (24), 523 (27) | ZGC is generational only. JEP 523 makes G1 the default in all environments |
| Panama | 454 (22), 537 (27), 548 | The Foreign Function & Memory API is final. The Vector API is in its twelfth incubator in JDK 27, the thirteenth is integrated for 28, and it stays incubating until Valhalla features reach preview |
| Valhalla | 401 | Value Objects (Preview) is integrated for JDK 28. Not in any GA release yet, and preview means opt-in, not production |
| Babylon | "Code Reflection (Incubator)", a JEP draft | Submitted, not targeted to any release. It would let libraries model Java code, for example to run it on GPUs |

**GraalVM Native Image** is outside the JDK. GraalVM publishes its own feature releases (on a Java 25 baseline in
December 2026), and Spring Boot builds native images with it. You get a fast start and a small footprint, but a
closed world: reflection needs hints, and the build takes minutes.

## The comparison, honestly

The workload matters more than the language. Most "AI services" in a Java shop **call** a model: a hosted API or an
inference server. The service itself is I/O-bound orchestration: retrieval, prompt assembly, tool calls, streaming,
auth, audit and cost control. Training and model research are a different job.

| Language (release, December 2026) | Where it's strong for AI backends | Where it's weaker |
|---|---|---|
| Java (JDK 25 LTS, JDK 27) | Peak throughput after JIT warm-up, virtual threads with plain blocking code, mature observability (JFR, Micrometer), Spring AI and LangChain4j, and the existing enterprise estate | Start-up and warm-up without an AOT cache or native image; heap headroom; new model SDKs often reach Python first |
| Python ([3.15](https://docs.python.org/3.15/whatsnew/3.15.html), 9 October 2026) | The model ecosystem: training, evaluation notebooks, new research code. Most AI talent knows it | The standard build still has the GIL. The free-threaded build has been officially supported but optional since 3.14 ([PEP 779](https://peps.python.org/pep-0779/)); the JIT is still experimental |
| Go ([1.27](https://go.dev/doc/devel/release), 19 August 2026) | Small static binaries, fast start, goroutines, a simple language for network services | A smaller AI library ecosystem; less framework support for enterprise integration |
| Kotlin ([2.5.0](https://kotlinlang.org/docs/releases.html), 2 December 2026) | Runs on the JVM, so it shares every Java library, including Spring AI; null safety; coroutines | Shares the JVM's start-up profile; a smaller hiring pool than Java |
| Rust ([1.100](https://blog.rust-lang.org/releases/), 12 November 2026) | No garbage collector, memory safety by ownership, predictable latency; common in inference engines and tokenisers | Slower to build business features; a steeper learning curve |
| C# ([.NET 10 LTS, .NET 11 STS](https://dotnet.microsoft.com/en-us/platform/support/policy/dotnet-core)) | Close to Java in model and tooling, with Native AOT publishing | Smaller footprint in Java-centric companies; the same "Python first" lag for new SDKs |
| TypeScript on Node.js ([Node 26 LTS](https://nodejs.org/en/about/previous-releases); TypeScript 7) | Streaming to browsers, one language with the front end, fast iteration | CPU-heavy work blocks the event loop. TypeScript 7's faster compiler, a native port written in Go, speeds type checking, not your service |

No benchmark numbers here on purpose. Published comparisons rarely match your workload. If an interviewer asks
"which is faster?", say what you would measure: p99 latency under realistic concurrency, start-up time to ready,
and memory per pod at the same throughput.

## How to answer "Why Java?"

1. **Name the workload.** "The model runs behind an API. Our service does retrieval, orchestration and audit."
2. **Give the Java reasons that matter for it.** Virtual threads for thousands of concurrent model calls with
   simple code; the team's existing Spring, security and observability; one deployment platform.
3. **Concede where Python wins.** Evaluation experiments and fine-tuning stay in Python. The boundary is an HTTP API
   or a queue, not a shared process.
4. **Name the risk and the mitigation.** Start-up time: an AOT cache on Java 25, or a native image if start-up
   dominates. SDK lag: a thin adapter behind a port, so a new provider is one class.

## Starter questions

**Q: What problem do virtual threads solve?**
Many concurrent tasks that **block on I/O**, written as plain blocking code. A blocked virtual thread releases its
carrier, so thousands can wait on model calls at once. They don't make CPU-bound work faster.

**Q: Is structured concurrency final?**
Not in any GA release as of December 2026. It was a preview API through JDK 27 (JEP 533). JEP 543, already
integrated for JDK 28 (due in March 2027), makes it final without further change. Using it on 25 needs `--enable-preview`.

**Q: What is Project Leyden's AOT cache?**
A file built in a training run (`-XX:AOTCacheOutput=app.aot`) and used at start (`-XX:AOTCache=app.aot`). It holds
loaded and linked classes and method profiles, so the JVM starts and warms up faster, keeping the JIT and full Java.

## Beginner questions

**Q: How do you stop 10,000 virtual threads from overloading a model provider?**
Don't pool virtual threads to limit them. Create one per task, and guard the scarce resource with a `Semaphore` or
the client's connection pool, sized to the provider's concurrency and rate limits. The worked example does this.

**Q: Python 3.14 removed the GIL, didn't it?**
No. 3.14 made the free-threaded build officially supported but optional (PEP 779). The default build still has
the GIL, and 3.15 still ships free-threading as a separate build. C extensions must support it: a build for the
free-threaded ABI (`cp315t`), or, new in 3.15, the free-threaded Stable ABI `abi3t` (PEP 803), which needs source changes.

**Q: What do compact object headers change for you?**
Each object header shrinks from 96 to 64 bits on 64-bit platforms. It's a product option in 25
(`-XX:+UseCompactObjectHeaders`) and the default in 27. Small-object-heavy heaps get smaller. Measure your own.

## Intermediate questions

**Q: AOT cache or GraalVM native image?**
Native image starts fastest with the least memory, but under a closed-world assumption: reflection, proxies and
profiles are fixed at build time. The AOT cache keeps the full JVM and JIT, with smaller gains and no code changes.
For scale-to-zero functions, native; for long-running services, usually the JVM with an AOT cache.

**Q: Go or Java for a new retrieval service?**
Both are I/O-bound-friendly. Go gives small binaries and fast start. Java gives Spring AI, existing security and
data libraries, and the team's skills. Choose on team, ecosystem and operations, then prove latency and memory.

**Q: Why is the Vector API still incubating after so many releases?**
Its JEP says it will incubate until the Valhalla features it needs are available in preview, then move to preview.
Value objects are only now integrated for JDK 28, as a preview.

## Final-round questions

**Q: The CTO wants to rewrite the Python RAG prototype in Java. Argue both sides.**
For: one platform, Spring Security and audit, virtual-thread concurrency, the team's on-call skills. Against: the
evaluation harness and experiments live in Python, and a rewrite freezes features. Usually: port the serving path,
keep evaluation in Python, share the golden set and the HTTP contract, and compare both on it before switching.

**Q: How would you show that Java start-up isn't a problem for this service?**
Measure time-to-ready and the first-minute p99 under the real autoscaling pattern. If cold starts hurt, train an
AOT cache in CI, keep a minimum replica count, or build a native image and run the test suite against it.

**Q: A colleague says "Valhalla shipped, so our records are now value objects." Respond.**
Not as of December 2026. JEP 401 is a preview, integrated for JDK 28 (due in March 2027). Records still have identity, and nothing changes
without opting in to preview features. Value classes would be declared differently, and `==` semantics change.

## Worked example

Five thousand model calls on virtual threads, limited to the 100 the provider allows. Save as `ModelFanOut.java`:

```java
import java.time.Duration;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.Semaphore;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.IntStream;

public class ModelFanOut {
    static final AtomicInteger inFlight = new AtomicInteger();
    static final AtomicInteger peak = new AtomicInteger();
    static final AtomicBoolean allVirtual = new AtomicBoolean(true);

    // Stands in for a blocking 50 ms HTTP call to a model provider.
    static String callModel(int i) throws InterruptedException {
        peak.accumulateAndGet(inFlight.incrementAndGet(), Math::max);
        allVirtual.compareAndSet(true, Thread.currentThread().isVirtual());
        try {
            Thread.sleep(Duration.ofMillis(50));
            return "answer-" + i;
        } finally {
            inFlight.decrementAndGet();
        }
    }

    public static void main(String[] args) throws Exception {
        int tasks = 5_000;
        Semaphore providerLimit = new Semaphore(100);   // the provider allows 100 concurrent requests
        long start = System.nanoTime();
        int answered = 0;
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            var futures = IntStream.range(0, tasks).mapToObj(i -> executor.submit(() -> {
                providerLimit.acquire();
                try {
                    return callModel(i);
                } finally {
                    providerLimit.release();
                }
            })).toList();
            for (Future<String> f : futures) {
                if (f.get().startsWith("answer-")) answered++;
            }
        }
        long millis = Duration.ofNanos(System.nanoTime() - start).toMillis();
        System.out.println("answered " + answered + " of " + tasks);
        System.out.println("every call ran on a virtual thread: " + allVirtual.get());
        System.out.println("peak concurrent calls within the limit: " + (peak.get() <= 100));
        System.out.println("elapsed ms: " + millis);
    }
}
```

Run `java ModelFanOut.java`. Expected output:

```text
answered 5000 of 5000
every call ran on a virtual thread: true
peak concurrent calls within the limit: true
elapsed ms: <varies: at least 2500, since 50 batches of 100 calls take 50 ms each>
```

All 5,000 virtual threads exist at once, but 4,900 of them wait cheaply on the semaphore. The provider never sees
more than 100 requests. Remove the semaphore and the program finishes much sooner, which is exactly how a real
provider ends up returning rate-limit errors.

## Practise it

**Practice:** Write a two-minute answer to "Why Java for our AI service?" for a team that already runs Spring Boot
on Kubernetes and has a Python data-science group. Use the four steps above, name two JEPs with their correct
status, and concede one point to Python. Then answer it again for a start-up with no Java code at all.

## References
- [JEP 444: Virtual Threads](https://openjdk.org/jeps/444)
- [JEP 543: Structured Concurrency](https://openjdk.org/jeps/543)
- [JEP 514: Ahead-of-Time Command-Line Ergonomics](https://openjdk.org/jeps/514)
- [JEP 401: Value Objects (Preview)](https://openjdk.org/jeps/401)
- [JDK 28 schedule and targeted JEPs](https://openjdk.org/projects/jdk/28/)
