## Caching and messaging

**Caching** with Redis:

```java
@Configuration
@EnableCaching                    // on a configuration class, once per application
class CacheConfig {}

@Service
class TopicService {
    @Cacheable(cacheNames = "topics", key = "#slug")
    public TopicView getTopic(String slug) { ... }

    @CacheEvict(cacheNames = "topics", key = "#r.topicSlug()")
    public LessonSummary upsertLesson(LessonRequest r) { ... }
}
```

## Messaging with Kafka

**Messaging** with Spring Kafka:

```java
@KafkaListener(topics = "lesson-completed")
void onCompleted(LessonCompleted event) { stats.increment(event.topic()); }
```

**Resilience4j** protects calls to other services:

```java
@CircuitBreaker(name = "progress", fallbackMethod = "noProgress")
@Retry(name = "progress")
Progress fetch(String user) { return client.get(user); }
```

Combine with timeouts on every HTTP client (`RestClient` + `JdkClientHttpRequestFactory`).