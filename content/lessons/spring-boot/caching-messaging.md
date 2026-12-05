**Baseline:** Spring Boot 4.2.0 (Spring Framework 7.1, Spring for Apache Kafka 4.2, Spring Data Redis 4.2),
Resilience4j 2.4, Java 21.
**Prerequisites:** *Spring Data JPA and Flyway* and *Global error handling and API design*.

## What you will learn
You will cache expensive reads with Spring's cache abstraction and Redis, react to events with a Kafka
listener, and protect calls to other services with timeouts, retries and a circuit breaker.

## Caching with the cache abstraction
`@EnableCaching` goes on one configuration class, once per application. Then `@Cacheable` on a public method
means: look in the cache first, and only run the method on a miss. `@CacheEvict` removes an entry when the data
changes. Add `spring-boot-starter-data-redis` and Spring Boot backs the caches with Redis, so every replica
shares them. `spring.cache.redis.time-to-live=10m` adds a safety net: entries never expire by default.

The traps:
- **Self-invocation.** Caching works through a proxy around the bean. A call from another method *in the same
  class* skips the proxy, so it skips the cache.
- **Serialisation.** The default Redis cache serialiser is Java serialisation, so cached types must implement
  `Serializable`. A changed class can't read old entries. Configure a JSON serialiser for long-lived caches.
- **Nulls.** `spring.cache.redis.cache-null-values` is `true` by default, so a "not found" is cached too. Add
  `unless = "#result == null"` if a missing record may appear soon.
- **Invalidation.** Evict on every write path, including admin tools and message consumers, or readers see
  stale data until the TTL ends.

## Async messaging with Kafka
Publishing an event such as `LessonCompleted` lets progress tracking, statistics and email each react, without
the publisher calling, or waiting for, any of them. `@KafkaListener(topics = "lesson-completed")` runs a method
for each record. Every listener needs a `group-id`: instances in one group share the topic's partitions.

Kafka delivers **at least once**, so a listener can see the same event twice after a crash or a rebalance.
Make handlers idempotent: store the event ID and skip IDs you have seen. Failures go to the container's
`DefaultErrorHandler`, which retries and can then hand the record to a `DeadLetterPublishingRecoverer`, so
one bad message doesn't block the partition. Saving to the database and then publishing is two writes that
can't share a transaction: see the outbox pattern in *Data ownership, sagas and the outbox*.

## Resilience for calls to other services
1. **Timeouts first.** Give every HTTP client connect and read timeouts, for example `RestClient` with a
   `JdkClientHttpRequestFactory`. Without them, a hung dependency holds your threads for ever.
2. **Retries**, only for idempotent calls, with growing delays. Spring Framework 7 has them built in:
   `@EnableResilientMethods` turns on `@Retryable` and `@ConcurrencyLimit`.
3. **A circuit breaker** stops calling a dependency that keeps failing and answers from a fallback.
   Resilience4j (`resilience4j-spring-boot4` plus `spring-boot-starter-aspectj`) adds `@CircuitBreaker`.

## Worked example
Generate a project with **Spring Cache Abstraction**, **Spring Data Redis** and **Spring for Apache Kafka**.
Add `spring-boot-starter-aspectj` and `io.github.resilience4j:resilience4j-spring-boot4:2.4.0` to `pom.xml`.

`src/main/resources/application.properties`:

```properties
spring.cache.type=redis
spring.cache.redis.time-to-live=10m
spring.kafka.bootstrap-servers=localhost:9092
spring.kafka.consumer.group-id=progress-stats
spring.kafka.listener.auto-startup=false
resilience4j.circuitbreaker.instances.progress.sliding-window-size=4
resilience4j.circuitbreaker.instances.progress.minimum-number-of-calls=4
resilience4j.circuitbreaker.instances.progress.failure-rate-threshold=50
resilience4j.circuitbreaker.instances.progress.wait-duration-in-open-state=30s
```

`auto-startup=false` keeps the listener stopped, so the demo runs without a Kafka broker.

`src/main/java/com/example/cache/Demo.java`:

```java
package com.example.cache;

import io.github.resilience4j.circuitbreaker.annotation.CircuitBreaker;
import java.io.Serializable;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;
import org.springframework.boot.CommandLineRunner;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.cache.annotation.EnableCaching;
import org.springframework.context.annotation.Configuration;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.resilience.annotation.EnableResilientMethods;
import org.springframework.resilience.annotation.Retryable;
import org.springframework.stereotype.Component;
import org.springframework.stereotype.Service;

record TopicView(String slug, String name) implements Serializable {}
record LessonCompleted(String eventId, String userId, String topic, int lessonId) {}

@Configuration
@EnableCaching                 // once per application, on a configuration class
@EnableResilientMethods        // turns on @Retryable and @ConcurrencyLimit
class AppConfig {}

@Service
class TopicService {
    private final Map<String, String> names = new ConcurrentHashMap<>(Map.of("spring-boot", "Spring Boot"));

    @Cacheable(cacheNames = "topics", key = "#slug")
    public TopicView getTopic(String slug) {
        System.out.println("  (database query for " + slug + ")");
        return new TopicView(slug, names.get(slug));
    }

    @CacheEvict(cacheNames = "topics", key = "#slug")
    public void renameTopic(String slug, String name) {
        names.put(slug, name);
    }
}

@Service
class ProgressClient {
    private final AtomicInteger calls = new AtomicInteger();

    @Retryable(maxRetries = 2, delay = 100, multiplier = 2, includes = IllegalStateException.class)
    public String fetch(String userId) {
        int attempt = calls.incrementAndGet();
        System.out.println("  progress-service attempt " + attempt);
        if (attempt < 3) throw new IllegalStateException("503 from progress-service");
        return userId + " has completed 4 lessons";
    }
}

@Service
class ProgressSummary {
    private final ProgressClient client;

    ProgressSummary(ProgressClient client) { this.client = client; }

    @CircuitBreaker(name = "progress", fallbackMethod = "noProgress")
    public String summary(String userId) { return client.fetch(userId); }

    String noProgress(String userId, Exception ex) { return "progress unavailable"; }
}

@Component
class LessonCompletedListener {
    @KafkaListener(topics = "lesson-completed")
    void onCompleted(LessonCompleted event) {
        System.out.println("completed " + event.lessonId() + " in " + event.topic());
    }
}

@Component
class Runner implements CommandLineRunner {
    private final TopicService topics;
    private final ProgressSummary progress;

    Runner(TopicService topics, ProgressSummary progress) {
        this.topics = topics;
        this.progress = progress;
    }

    @Override
    public void run(String... args) {
        System.out.println("1st read: " + topics.getTopic("spring-boot").name());
        System.out.println("2nd read: " + topics.getTopic("spring-boot").name());
        topics.renameTopic("spring-boot", "Spring Boot 4");
        System.out.println("3rd read: " + topics.getTopic("spring-boot").name());
        System.out.println("progress: " + progress.summary("asha"));
    }
}
```

Build with `./mvnw package -DskipTests`. With no Redis server, switch to the in-memory cache when you run it:

```bash
java -jar target/cache-0.0.1-SNAPSHOT.jar --spring.cache.type=simple --spring.main.banner-mode=off --logging.level.root=warn
```

Expected output:

```text
  (database query for spring-boot)
1st read: Spring Boot
2nd read: Spring Boot
  (database query for spring-boot)
3rd read: Spring Boot 4
  progress-service attempt 1
  progress-service attempt 2
  progress-service attempt 3
progress: asha has completed 4 lessons
```

The second read is served from the cache, so the database line doesn't appear. The eviction forces the third
read back to the database, and it returns the new name. The first two calls to the progress service fail and
`@Retryable` tries again after 100 ms and then 200 ms; the third attempt succeeds, so the breaker stays closed.

A trap worth knowing for interviews: a Resilience4j `fallbackMethod` runs whenever the call throws, not only
when the circuit is open. If all three attempts fail, `summary` returns "progress unavailable" while the
breaker is still `CLOSED` with one failed call recorded, because it needs four calls before it can open.

## Practice and self-review
- Call `getTopic` from a new method inside `TopicService` and run again. Why does the cache stop working?
- Change `attempt < 3` to `attempt < 10`. What does `summary` return now, and which component decided that?
- The listener receives the same `LessonCompleted` twice. Sketch how `eventId` makes the second delivery harmless.
- Remove `implements Serializable` and run against a real Redis. Where and when does it fail?

## References
- [Spring Boot: caching](https://docs.spring.io/spring-boot/reference/io/caching.html)
- [Spring Framework: resilience features](https://docs.spring.io/spring-framework/reference/core/resilience.html)
- [Spring for Apache Kafka reference](https://docs.spring.io/spring-kafka/reference/)
- [Resilience4j: CircuitBreaker](https://resilience4j.readme.io/docs/circuitbreaker)
