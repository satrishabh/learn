**Baseline:** Spring Boot 4.2.0 (Spring Framework 7.1, Micrometer 1.18, Micrometer Tracing 1.8), Java 21; Java 25 for the AOT cache. **Who this is for:** senior candidates who will be asked how a Spring service behaves under load, at start-up and when it fails. The Spring Boot topic's *Production: Docker, native images and Kubernetes* lesson covers image layers, probes and the basic start-up options; this lesson is the interview layer on top.

## Starter questions

**Q: What is the Micrometer Observation API?**
One instrumentation point that several handlers consume. You wrap work in an `Observation` with a name and
key values; Micrometer turns it into a timer metric, and Micrometer Tracing turns the same observation into a
span. Spring instruments HTTP servers and clients, `@Scheduled` methods and, when enabled, messaging templates
and listeners this way, so you get metrics and traces without separate code.

**Q: How do you turn on virtual threads in Spring Boot?**
On Java 21 or later, set `spring.threads.virtual.enabled=true`. Tomcat then serves each request on a virtual
thread, and the auto-configured task executor and scheduler use them too, so `@Async` work runs on virtual
threads, as the worked example shows. Virtual threads are daemon threads: an application whose only work is
scheduled needs `spring.main.keep-alive=true` to stay up.

**Q: What does graceful shutdown do?**
It is the default (`server.shutdown=graceful`). On `SIGTERM` the server stops accepting new requests and waits
for in-flight ones, up to `spring.lifecycle.timeout-per-shutdown-phase` (30 seconds by default), before the
context closes and beans are destroyed.

## Beginner questions

**Q: Which metrics would you put on a service dashboard first?**
The RED metrics from `http.server.requests`: rate, errors (by status and `outcome`) and duration percentiles per
URI template. Then saturation: HikariCP active and pending connections, JVM heap and GC pause time, thread
counts, and HTTP client latency per downstream. Alert on symptoms users feel (error rate, latency against an
SLO), not on CPU.

**Q: Why must metric tags have low cardinality?**
Every distinct combination of tag values is a separate time series held in memory and stored by the backend. A
tag such as user ID or raw URL creates millions of series, and the service or the metrics backend runs out of
memory. That is why Spring tags HTTP metrics with the URI **template** (`/orders/{id}`). Put high-cardinality
values on spans as high-cardinality key values instead, where they are sampled.

**Q: How are traces exported in Boot 4?**
Micrometer Tracing with the OpenTelemetry bridge and an OTLP exporter; `spring-boot-starter-opentelemetry` sets
this up. The default sampling probability is 0.1 (`management.tracing.sampling.probability`), so only a tenth of
traces are kept unless you change it. Trace and span IDs go into the log MDC, which links logs to traces.

## Intermediate questions

**Q: Do virtual threads make a service faster?**
No: they make blocking cheap. Throughput improves when threads spend most of their time waiting on I/O, because
you are no longer limited by a pool of 200 platform threads. CPU-bound work gains nothing. And the limit moves:
10,000 concurrent requests now reach your database pool of 20 connections or a rate-limited partner API at once.
Keep bounded resources bounded, with the connection pool, a semaphore, or Framework 7's
`@ConcurrencyLimit`, as the worked example does.

**Q: What is pinning, and is it still a problem?**
A virtual thread is pinned when it can't unmount from its carrier thread while blocked. On Java 21 that happens
inside `synchronized` blocks, so blocking I/O there ties up a carrier, and with few carriers the application can
stall. JEP 491, delivered in Java 24, removed pinning for `synchronized`; native calls can still pin. On Java 21,
prefer `ReentrantLock` around blocking calls in hot paths, and diagnose with the `jdk.VirtualThreadPinned` JFR
event.

**Q: Compare the start-up options: CDS, the AOT cache, Spring AOT and a native image.**
| Option | What it does | Cost |
|---|---|---|
| CDS (Java 21) | Archives parsed classes from a training run | Extract the jar; retrain on every release |
| AOT cache (Java 25) | Also caches linked classes and method profiles (JEPs 483, 514, 515): `-XX:AOTCacheOutput` then `-XX:AOTCache` | Same Java version and class path as the training run |
| Spring AOT on the JVM | Generates bean definitions at build time (`spring.aot.enabled=true`) | Profiles and conditions fixed at build time |
| GraalVM native image | Compiles everything ahead of time, closed world | Long builds, reflection hints, no JIT, peak throughput often lower |

The JVM options keep the JIT and full compatibility; native images win on start-up time and memory, for
scale-to-zero and CLIs.

**Q: What breaks most often when a Spring app becomes a native image?**
Anything decided at run time: reflection, dynamic proxies, resources and serialisation that the static analysis
can't see. Spring's AOT engine generates hints for what it knows; you add `RuntimeHintsRegistrar` or
`@RegisterReflectionForBinding` for the rest, and libraries without metadata fail at run time, not build time.
Profiles and `@ConditionalOnProperty` choices are frozen at build time. Run the tests as native too.

## Final-round questions

**Q: After a deployment, pods restart in a loop under load while start-up alone is fine. Diagnose.**
Look at why they are killed. `OOMKilled` means the container limit is too small for heap plus metaspace, thread
stacks and direct buffers; set `-XX:MaxRAMPercentage` and measure. A failed liveness probe under load often means
the probe checks a dependency, or the server is saturated and the probe itself queues; liveness should reflect
only the process. Also check for a start-up probe, so slow warm-up isn't treated as death.

**Q: One instance of five shows twice the p99 latency of the others. What do you check?**
Compare per-instance metrics: GC pauses and heap (a leak or bigger heap pressure), CPU throttling from the
container quota, a noisy neighbour on the node, connection pool waits, and uneven load-balancing (sticky
connections from HTTP/2 or keep-alive). Take a thread dump and a short JFR recording on that instance only, and
compare with a healthy one. Replace the pod only after capturing the evidence.

**Q: Design the observability for a new payment service.**
Observations around every external call and business step, with low-cardinality tags (operation, outcome,
provider). Business metrics such as payments authorised and declined per provider. Traces with W3C propagation
across HTTP and Kafka, sampled at a rate you can afford, with failures prioritised where your collector supports
tail sampling. Structured logs with trace IDs and no card data. SLOs on authorisation latency and error rate with
burn-rate alerts. Health groups that separate liveness from readiness.

## Worked example

Virtual threads behind `@Async`, a Framework 7 concurrency limit protecting a slow dependency from ten
simultaneous virtual threads, and an observation recorded as tagged timers. Generate a Spring Boot 4.2 project
named `prod` with **Spring Boot Actuator**, and replace the generated application class.

Save as `src/main/java/com/example/prod/ProdApplication.java`:

```java
package com.example.prod;

import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.observation.Observation;
import io.micrometer.observation.ObservationRegistry;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.resilience.annotation.ConcurrencyLimit;
import org.springframework.resilience.annotation.EnableResilientMethods;
import org.springframework.scheduling.annotation.Async;
import org.springframework.scheduling.annotation.EnableAsync;
import org.springframework.stereotype.Service;

@SpringBootApplication
@EnableAsync
@EnableResilientMethods
public class ProdApplication {
    public static void main(String[] args) {
        SpringApplication.run(ProdApplication.class, args).close();
    }

    @Bean
    ApplicationRunner demo(Reports reports, Inventory inventory, ObservationRegistry observations, MeterRegistry meters) {
        return args -> {
            System.out.println("@Async ran on a virtual thread: " + reports.build().get());

            try (ExecutorService pool = Executors.newVirtualThreadPerTaskExecutor()) {
                for (int i = 1; i <= 10; i++) {
                    int sku = i;
                    pool.submit(() -> Observation.createNotStarted("inventory.check", observations)
                        .lowCardinalityKeyValue("warehouse", sku % 2 == 0 ? "north" : "south")
                        .observe(() -> inventory.check(sku)));
                }
            }                                              // close() waits for all ten tasks
            System.out.println("calls: 10, most at once inside check(): " + inventory.maxActive());
            meters.find("inventory.check").timers().stream()
                .map(t -> "timer " + t.getId().getName() + " " + t.getId().getTags() + " count=" + t.count())
                .sorted().forEach(System.out::println);
        };
    }
}

@Service
class Reports {
    @Async
    public CompletableFuture<Boolean> build() {
        return CompletableFuture.completedFuture(Thread.currentThread().isVirtual());
    }
}

@Service
class Inventory {
    private final AtomicInteger active = new AtomicInteger();
    private final AtomicInteger maxActive = new AtomicInteger();

    public int maxActive() { return maxActive.get(); }     // a method, not a field: this bean is a proxy

    @ConcurrencyLimit(2)                                   // a bulkhead: virtual threads are cheap, the database is not
    public void check(int sku) {
        maxActive.accumulateAndGet(active.incrementAndGet(), Math::max);
        try {
            Thread.sleep(50);                              // a slow downstream call
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } finally {
            active.decrementAndGet();
        }
    }
}
```

Save as `src/main/resources/application.properties`:

```properties
spring.threads.virtual.enabled=true
```

Build with `./mvnw -q package -DskipTests`, then run
`java -jar target/prod-0.0.1-SNAPSHOT.jar --spring.main.banner-mode=off --logging.level.root=off`.

Expected output:

```text
@Async ran on a virtual thread: true
calls: 10, most at once inside check(): 2
timer inventory.check [tag(error=none), tag(warehouse=north)] count=5
timer inventory.check [tag(error=none), tag(warehouse=south)] count=5
```

Ten virtual threads called `check` at once, and the limit let only two in at a time; the others waited without
holding a platform thread. Each observation became a timer, one series per value of the low-cardinality
`warehouse` key, with Micrometer's `error` tag added. Note `maxActive()` is a method: `Inventory` is a CGLIB proxy,
and reading a field through the proxy would give `null`.

## Practise it

**Practice:** Remove `@ConcurrencyLimit` and predict the second line. Then add `.highCardinalityKeyValue("sku",
String.valueOf(sku))` to the observation and explain why the number of timers doesn't change. Finally, switch
`spring.threads.virtual.enabled` off and explain what the first line prints, and why.

## References
- [Spring Boot: observability](https://docs.spring.io/spring-boot/reference/actuator/observability.html)
- [Spring Boot: virtual threads](https://docs.spring.io/spring-boot/reference/features/spring-application.html#features.spring-application.virtual-threads)
- [Spring Boot: AOT cache](https://docs.spring.io/spring-boot/reference/packaging/aot-cache.html)
- [JEP 491: Synchronize Virtual Threads without Pinning](https://openjdk.org/jeps/491)
- [Spring Framework: resilience features](https://docs.spring.io/spring-framework/reference/core/resilience.html)
