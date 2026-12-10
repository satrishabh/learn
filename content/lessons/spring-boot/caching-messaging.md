**Baseline:** Spring Boot 4.2.0 (Spring Framework 7.1.0, Spring for Apache Kafka 4.2.0, Spring Data Redis 4.2.0),
Resilience4j 2.4.0, on Java 25; the example also runs on Java 21.
**Prerequisites:** "Spring Data JPA and Flyway" in this topic, "Global error handling and API design" in the Spring Web topic,
and "Proxies, AOP and why self-invocation skips them" in the Spring Core topic.

## What you will learn
- Cache expensive reads with Spring's cache abstraction, back the caches with Redis, and know its defaults.
- React to events with a Kafka listener, and why it has to handle the same event twice.
- Protect calls to other services with timeouts, retries and a circuit breaker, in that order.

## Caching with the cache abstraction
The Spring Boot docs: "Spring Boot auto-configures the cache infrastructure as long as caching support is enabled
by using the @EnableCaching annotation." Put it on a configuration class of its own; the docs advise against
adding it to the main application class. Then `@Cacheable` on a public method means: look in the cache first, and
run the method only on a miss. `@CacheEvict` removes an entry when the data changes.

With no cache library, Spring Boot uses a simple in-memory provider built on concurrent maps. Add
`spring-boot-starter-data-redis`, and a `RedisCacheManager` is configured when Redis is available, so every
instance of the application shares the same entries. Know its defaults (Spring Boot 4.2.0 configuration metadata
and the Spring Data Redis reference):

| Setting | Default | What it means |
|---|---|---|
| `spring.cache.redis.time-to-live` | not set | "By default the entries never expire" |
| `spring.cache.redis.cache-null-values` | `true` | A `null` result is cached too |
| Value serializer | `JdkSerializationRedisSerializer` | Cached types must be `Serializable` |

Set a time to live as a safety net, add `unless = "#result == null"` if a missing record may appear soon, and
consider a JSON serializer for caches that outlive a release.

Caching works through a proxy around the bean, the same mechanism as in "Proxies, AOP and why
self-invocation skips them". A call from another method of the same class skips the proxy, so it skips the cache. Run against this
lesson's example, a method in `TopicService` that called `getTopic("java")` twice printed the database line both
times.

## Async messaging with Kafka
Publishing an event such as `LessonCompleted` lets progress tracking, statistics and email each react, without
the publisher calling, or waiting for, any of them. `@KafkaListener(topics = "lesson-completed")` runs a method for
each record. Every listener belongs to a consumer group, set with `spring.kafka.consumer.group-id`.

**Expect duplicates.** Spring for Apache Kafka commits the offset after processing: it sets `enable.auto.commit`
to `false`, and the default `AckMode` is `BATCH`, which commits "when all the records returned by the `poll()` have
been processed". If the application stops after handling a record but before that commit, the record is delivered
again. Make handlers idempotent: store the event id and skip ids you have seen.

**Failures** go to the container's `DefaultErrorHandler`. Its default back-off is `FixedBackOff(0L, 9)`: nine
retries with no delay, after which the record is logged at `ERROR` level. Give it a back-off and a
`DeadLetterPublishingRecoverer`, which publishes the failed record to a dead-letter topic, so one bad message
doesn't hold up the partition. Saving to the database and then publishing is two writes that can't share a
transaction: see the outbox pattern in "Data ownership, sagas and the outbox".

## Resilience for calls to other services
```mermaid
flowchart LR
  C["summary(userId)"] --> B{"Circuit<br/>open?"}
  B -->|"yes"| F["fallback"]
  B -->|"no"| R["@Retryable fetch:<br/>up to 1 + maxRetries attempts"]
  R -->|"an attempt succeeds"| OK["result; breaker records a success"]
  R -->|"every attempt fails"| X["breaker records a failure"]
  X --> F
```

1. **Timeouts first.** The JDK's `HttpRequest` documentation says not setting a timeout is the same as an infinite
   one, "i.e. block forever". For the clients Spring Boot builds, set `spring.http.clients.connect-timeout` and
   `spring.http.clients.read-timeout`; neither has a default.
2. **Retries**, only for idempotent calls, with growing delays. Spring Framework has them built in:
   `@EnableResilientMethods` turns on `@Retryable` and `@ConcurrencyLimit`. In 7.1.0, `@Retryable` defaults to 3
   retries after the first failure, a 1,000 ms delay and a multiplier of 1.0 (no growth), for any exception.
3. **A circuit breaker** stops calling a dependency that keeps failing and answers from a fallback. Resilience4j
   (`resilience4j-spring-boot4` plus `spring-boot-starter-aspectj`; release 2.4.0 added Spring Boot 4 support) adds
   `@CircuitBreaker`. Its defaults are a sliding window of 100 calls, at least 100 calls before it can open, a 50%
   failure threshold and 60 s in the open state, which is why the example lowers them.

Two Resilience4j facts surprise people. The fallback is not only for an open circuit: "every exception is
forwarded to a fallback method executor", "independently of the current state of the circuit breaker". And the
breaker can't open before `minimumNumberOfCalls`: the docs give the example of a breaker that has recorded only 9 calls
staying closed even though all 9 failed.

## Common mistakes
- **Self-invocation:** calling a `@Cacheable` or `@Retryable` method from the same class, where no proxy runs.
- **No time to live** on a Redis cache, so stale entries stay until someone evicts them.
- **Evicting on one write path only.** Admin tools and message consumers change data too.
- **A non-idempotent listener**, which double-counts a lesson when a record is delivered again.
- **Retrying a call that isn't idempotent**, such as a payment, or retrying without a timeout.
- **Reading a fallback result as "the circuit is open".** It ran because the call threw.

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

Output on Java 25 (Java 21 prints the same):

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

In the output, the second read is served from the cache, so the database line doesn't appear. The eviction sends
the third read back to the database, which returns the new name. The first two calls to the progress service fail
and `@Retryable` tries again after 100 ms and then 200 ms; the third attempt succeeds, so the breaker records a
success.

Changing `attempt < 3` to `attempt < 10` and printing the breaker's state afterwards gave this, on the same run:

```text
progress: progress unavailable
breaker: CLOSED, failed calls 1
```

All three attempts failed, so `summary` threw once, the breaker recorded one failure and stayed closed (it needs
four calls before it can open), and the fallback answered anyway.

**In real projects and interviews:** caching, events and resilience are where a working service meets production
load. "Why didn't my `@Cacheable` work?", "what happens if a Kafka consumer crashes?" and "retry or circuit
breaker?" are common questions, and the answers above are the ones that show you have run these in production.

## Practice and self-review
- Call `getTopic` from a new method inside `TopicService` and run again. Why does the cache stop working?
- Change `attempt < 3` to `attempt < 10`. What does `summary` return, and which component decided that?
- The listener receives the same `LessonCompleted` twice. Sketch how `eventId` makes the second delivery harmless.
- Remove `implements Serializable` and run against a real Redis. Where and when does it fail?
- Configure a `DefaultErrorHandler` with three attempts a second apart and a `DeadLetterPublishingRecoverer`.

## References
- [Spring Boot: caching (@EnableCaching, the simple provider, Redis)](https://docs.spring.io/spring-boot/reference/io/caching.html)
- [Spring Boot: common application properties (spring.cache.redis.*, spring.http.clients.*, spring.kafka.*)](https://docs.spring.io/spring-boot/appendix/application-properties/index.html)
- [Spring Framework: cache annotations and proxy mode](https://docs.spring.io/spring-framework/reference/integration/cache/annotations.html)
- [Spring Data Redis: Redis cache and the RedisCacheConfiguration defaults](https://docs.spring.io/spring-data/redis/reference/redis/redis-cache.html)
- [Spring for Apache Kafka: committing offsets and AckMode](https://docs.spring.io/spring-kafka/reference/kafka/receiving-messages/message-listener-container.html)
- [Spring for Apache Kafka: error handling, DefaultErrorHandler and dead-letter publishing](https://docs.spring.io/spring-kafka/reference/kafka/annotation-error-handling.html)
- [Spring Boot: Apache Kafka support](https://docs.spring.io/spring-boot/reference/messaging/kafka.html)
- [Spring Framework: resilience features (@Retryable, @ConcurrencyLimit)](https://docs.spring.io/spring-framework/reference/core/resilience.html)
- [HttpRequest.Builder.timeout (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.net.http/java/net/http/HttpRequest.Builder.html#timeout(java.time.Duration))
- [Resilience4j: CircuitBreaker (defaults, minimum number of calls)](https://resilience4j.readme.io/docs/circuitbreaker)
- [Resilience4j: Spring Boot getting started (fallback methods)](https://resilience4j.readme.io/docs/getting-started-3)
- [Resilience4j releases (2.4.0: Spring Boot 4 support)](https://github.com/resilience4j/resilience4j/releases)
