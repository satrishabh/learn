**Baseline:** JDK 25 (the current LTS) for the worked example; JDK 27 is the latest release and JDK 28 is due in March 2027. Framework versions from Maven Central and PyPI on 3 December 2026: Spring AI 2.1.0, LangChain4j 1.24.1, LangChain 1.5.2, LangGraph 1.2.25, LlamaIndex 0.14.26, CrewAI 1.15.48. **Prerequisites:** steps 1 and 8 of this topic; the Java Interviews track for virtual threads.

## The honest comparison

| | Python | Java |
|---|---|---|
| Model research and training | The default: PyTorch, Hugging Face, notebooks | Rare; you call models, you don't train them |
| GenAI application frameworks | LangChain, LangGraph, LlamaIndex, CrewAI and many more; new ideas usually appear here first | Spring AI and LangChain4j cover chat, RAG, tools, MCP, memory, evaluation and agents |
| Evaluation tooling | Broad (for example RAGAS) | Spring AI evaluators, or your own harness (step 6) |
| Existing enterprise services | Often a separate service | Often the system of record already: add AI where the data, security and transactions live |
| Concurrency for I/O-bound calls | `asyncio`, which needs async libraries end to end | Virtual threads: plain blocking code, one cheap thread per call |
| Types and refactoring | Optional type hints | Compile-time types; records and enums map to structured output |
| Operations | Depends on the team | Mature: JFR, Micrometer, Spring Boot Actuator, known deployment patterns |

A senior answer avoids tribalism: "Prototype and evaluate where the tools are richest, often Python. Ship the feature where the rest of the system lives. For us that's Spring, so the model call is one more integration with the same security, observability and tests."

Interviewers also ask about TypeScript or Go. The same reasoning applies: choose the language of the service that owns the data and the users, and check that the AI framework there supports the features you need (tools, MCP, structured output, your vector store).

## Java features that matter for GenAI services

**Virtual threads** (JEP 444, final in JDK 21). A model call is mostly waiting: hundreds of milliseconds to seconds. Virtual threads make thousands of concurrent blocking calls cheap without reactive code. Since JDK 24 (JEP 491), a virtual thread blocking inside `synchronized` no longer pins its carrier thread. Limit concurrency with a semaphore or the provider's rate limit, not with a small thread pool.

**Scoped values** (JEP 506, final in JDK 25). An immutable value bound for the duration of a call, such as a tenant id or request id, readable by everything the call invokes. Cheaper and safer than `ThreadLocal` with many virtual threads.

**Structured concurrency** treats a group of concurrent subtasks (fan-out to several retrievers or models) as one unit that succeeds, fails or is cancelled together. It was a preview API through JDK 27 (JEP 505 in 25, JEP 525 in 26, JEP 533 in 27). JEP 543, which finalises it, is integrated for JDK 28.

**Foreign Function and Memory API** (JEP 454, final in JDK 22). Calls native libraries and manages off-heap memory without JNI glue code. That is how a JVM process can bind a native inference or tokenisation library. The `jextract` tool generates the bindings from C header files. Calling a restricted method prints a warning unless you pass `--enable-native-access`.

**Vector API** (`jdk.incubator.vector`). SIMD computation, useful for similarity scores over embeddings. Still incubating: JEP 537 is the twelfth incubator (JDK 27), and JEP 548, targeted to JDK 28, is the thirteenth and adds `Float16` lanes. JEP 548 says it will incubate until the necessary Project Valhalla features are available as previews. Don't call it final in an interview.

**Start-up and footprint.** Project Leyden's ahead-of-time cache (JEP 483 in JDK 24; JEPs 514 and 515 in JDK 25) speeds up start-up and warm-up. GraalVM Native Image compiles a whole application ahead of time. In September 2025 Oracle announced that GraalVM would evolve independently of the Java SE release train, so check its current status before you build on it.

## Starter questions

**Q: Why is Python dominant in AI?**
Training and research happen there: PyTorch, Hugging Face, notebooks and most papers' code. Many GenAI frameworks and evaluation tools appear in Python first.

**Q: What can a Java team use for GenAI?**
Spring AI (Spring's project, now 2.1) and LangChain4j (an independent library, 1.24.x). Both cover chat models, embeddings, vector stores, RAG, tool calling, MCP and memory, with Spring Boot integration.

**Q: What are virtual threads, and why do they suit LLM calls?**
Lightweight threads managed by the JVM (final in JDK 21). An LLM call spends almost all its time waiting on the network, and a blocked virtual thread releases its carrier, so you can run thousands of calls concurrently with simple blocking code.

## Beginner questions

**Q: Your team writes Java but the data scientists prototype in Python. How do you work together?**
Agree on the interface, not the language: the prompt, the retrieval settings and the golden set. Data scientists iterate in notebooks; the Java service implements the same pipeline, and both run the same evaluation set, so results are comparable.

**Q: Is the Vector API ready for production use?**
It is still an incubator module in JDK 27 and in the JEP targeted to JDK 28, so you must add `--add-modules jdk.incubator.vector` and accept API changes between releases. Many teams compute similarity in the vector database instead, which is usually where it belongs.

**Q: How would you call a native inference library from Java?**
With the FFM API (final since JDK 22): generate bindings with `jextract` from the library's headers, manage native memory with an `Arena`, and enable native access for your module. JNI is the older alternative, with hand-written glue code.

## Intermediate questions

**Q: Python's `asyncio` or Java's virtual threads for 10,000 concurrent model calls?**
Both work. `asyncio` needs async-aware libraries throughout, and one blocking call stalls its event loop. Virtual threads keep ordinary blocking code and stack traces. In both, the real limit is the provider's rate limit, so you need a concurrency cap and backoff either way.

**Q: When would you build the AI part in Python even in a Java shop?**
When you need a capability only the Python ecosystem has: fine-tuning, a specific evaluation library, a research technique. Run it as a separate service with a clear API, and keep the user-facing feature in Java. Remember that two stacks cost more to operate than one.

**Q: What does Scoped Values give you over `ThreadLocal` in an AI service?**
An immutable binding with a clear lifetime (the duration of a call), no risk of leaking values between pooled threads, and cheap inheritance by child threads in structured concurrency. Good for tenant id, request id and budget context.

## Final-round questions

**Q: Your CTO asks: "Should we rewrite our Spring services in Python to do AI?" Answer.**
No, not for that reason. The AI work in most products is calling models, retrieving data and enforcing rules, all of which Spring AI does in the services that already own the data, security and transactions. Use Python where it's strictly better (training, research, some evaluation), behind APIs. Prove it with a pilot: one feature in Spring AI, evaluated with the same golden set the Python prototype used.

**Q: Fan out one question to three retrievers and two models with a two-second deadline. How in Java?**
Virtual threads per subtask, a deadline applied to the whole group, cancellation of the rest when the deadline passes, and partial results allowed for retrievers but not for the final answer. Structured concurrency expresses exactly this; it is final from JDK 28, and a preview API before that.

**Q: What recent Java changes would you mention for AI workloads, and how sure are you of each?**
Final: virtual threads (JDK 21), FFM API (JDK 22), scoped values (JDK 25), Leyden's AOT cache (JDK 24 and 25). Still incubating: the Vector API. Coming in JDK 28 (integrated or targeted, not yet released): structured concurrency final and value objects in preview. Saying which status each has is part of the answer.

## Worked example

Two features from the list above, on JDK 25: 1,000 simulated model calls on virtual threads with a scoped tenant id, and a call into the C library through the FFM API. Save as `JavaForAi.java`.

```java
import java.lang.foreign.Arena;
import java.lang.foreign.FunctionDescriptor;
import java.lang.foreign.Linker;
import java.lang.foreign.MemorySegment;
import java.lang.foreign.ValueLayout;
import java.lang.invoke.MethodHandle;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

public class JavaForAi {

    // JEP 506 (final in JDK 25): an immutable value bound for the duration of a call, visible to callees.
    static final ScopedValue<String> TENANT = ScopedValue.newInstance();

    /** Stands in for a blocking HTTP call to a model or embedding API: 200 ms of waiting, no CPU. */
    static String embed(String chunk) throws InterruptedException {
        Thread.sleep(Duration.ofMillis(200));
        return TENANT.get() + ":" + chunk;
    }

    public static void main(String[] args) throws Throwable {
        // 1. Virtual threads (JEP 444, JDK 21): one cheap thread per blocking call.
        List<String> chunks = new ArrayList<>();
        for (int i = 0; i < 1_000; i++) chunks.add("chunk-" + i);

        long start = System.nanoTime();
        List<String> results = new ArrayList<>();
        try (ExecutorService pool = Executors.newVirtualThreadPerTaskExecutor()) {
            List<Future<String>> futures = new ArrayList<>();
            for (String c : chunks) {
                // Bind the tenant for this task; embed() and anything it calls can read it.
                futures.add(pool.submit(() -> ScopedValue.where(TENANT, "acme").call(() -> embed(c))));
            }
            for (Future<String> f : futures) results.add(f.get());
        }
        long millis = Duration.ofNanos(System.nanoTime() - start).toMillis();
        System.out.println("calls: " + results.size() + ", first: " + results.getFirst());
        System.out.println("finished in under 5 seconds: " + (millis < 5_000));

        // 2. Foreign Function & Memory API (JEP 454, final in JDK 22): call a C function with no JNI glue.
        //    Native inference libraries are bound the same way, usually with jextract-generated code.
        Linker linker = Linker.nativeLinker();
        MethodHandle strlen = linker.downcallHandle(
                linker.defaultLookup().find("strlen").orElseThrow(),
                FunctionDescriptor.of(ValueLayout.JAVA_LONG, ValueLayout.ADDRESS));
        try (Arena arena = Arena.ofConfined()) {
            MemorySegment text = arena.allocateFrom("Spring AI on the JVM");
            System.out.println("strlen via FFM: " + (long) strlen.invokeExact(text));
        }
    }
}
```

Run `java --enable-native-access=ALL-UNNAMED JavaForAi.java` with JDK 25. Expected output:

```text
calls: 1000, first: acme:chunk-0
finished in under 5 seconds: true
strlen via FFM: 20
```

A thousand 200 ms calls one after another would take 200 seconds; on virtual threads they overlap and finish in well under a second on a typical machine. Without `--enable-native-access`, the program still runs, but the JVM prints a warning about the restricted method on standard error.

## Practise it

**Practice:** Replace the virtual-thread executor with `Executors.newFixedThreadPool(10)` and time it. Explain the result in one sentence. Then add a `Semaphore` that allows at most 50 concurrent calls to the virtual-thread version, and say why a real service needs that limit.

## References
- [JEP 444: Virtual Threads](https://openjdk.org/jeps/444)
- [JEP 506: Scoped Values](https://openjdk.org/jeps/506)
- [JEP 454: Foreign Function and Memory API](https://openjdk.org/jeps/454)
- [JEP 548: Vector API (Thirteenth Incubator)](https://openjdk.org/jeps/548)
- [Inside Java: Detaching GraalVM from the Java ecosystem train](https://inside.java/2025/09/17/detaching-graalvm-java-ecosystem/)
