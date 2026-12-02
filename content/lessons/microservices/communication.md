**Baseline:** Architecture concepts; the example runs on Node.js 24.
**Prerequisites:** *Monolith vs microservices*, and how an HTTP request and response work.

## What you will learn
You will choose between a synchronous call and an asynchronous message for each interaction, see what each
choice does to the caller, and keep the contracts between services stable as they change.

## Two styles
| Style | Examples | The caller... | Use it when |
|---|---|---|---|
| Synchronous request-response | REST over HTTP, gRPC | waits for the answer | the caller needs the answer now, such as a page that shows a learner's progress |
| Asynchronous event | Kafka, RabbitMQ, SNS with SQS | publishes a fact and carries on | others need to *react* to something that happened, such as `LessonCompleted` |
| Asynchronous command | A work queue | hands off a task | work can happen later, such as sending an email |

**Synchronous calls** are simple to write and debug, but they couple the services in time. The caller is only
as available as everything it calls, the latencies add up, and a slow dependency ties up the caller's threads.
So every synchronous call needs a **timeout** and a plan for when it fires, usually a fallback.

**Events** decouple in time. The publisher doesn't know or wait for its consumers, so you can add a new
consumer without changing the publisher. The price is **eventual consistency**: for a moment, other services
haven't seen the change yet. The design has to allow for that.

## Events versus commands
- An **event** names a fact in the past tense: `LessonCompleted`. Any number of consumers may react, or none.
  It is published to a topic.
- A **command** asks one receiver to do something: `SendWelcomeEmail`. It goes to a queue, and exactly one worker
  should handle it.

Don't disguise commands as events. If the publisher needs to know the outcome, it's a request.

Messaging brings its own rules. Most brokers deliver **at least once**, so consumers must handle duplicates
(see *Data ownership, sagas and the outbox*). Order is only kept within a partition or queue, so give related
messages the same key, such as the user ID.

## Contracts and gateways
- **Write the contract down:** OpenAPI for REST, Protocol Buffers for gRPC, and AsyncAPI or a schema registry
  for events.
- **Change it compatibly.** Adding an optional field is safe. Removing or renaming a field, or changing its
  type, breaks consumers. For a breaking change, publish a new version beside the old one, move consumers, then
  retire the old one.
- **Be tolerant when reading.** Ignore fields you don't know, so producers can add fields freely.
- **Put a gateway in front for outside clients.** An API gateway or Kubernetes ingress routes requests, ends
  TLS, and applies authentication and rate limits in one place. Internal calls shouldn't go through it.

## Worked example
This script shows both styles in one process: a slow progress-service called synchronously, and an event
handled by two consumers. An `EventEmitter` stands in for the broker. Save as `calls.mjs`:

```javascript
import { EventEmitter } from 'node:events';
import { createServer } from 'node:http';

// progress-service: healthy, but slow today (800 ms per request)
const progress = createServer((req, res) => {
  setTimeout(() => res.end(JSON.stringify({ completed: 12 })), 800);
});
await new Promise((resolve) => progress.listen(0, resolve));
const url = `http://localhost:${progress.address().port}/progress/asha`;

// 1. Synchronous: the caller waits, so it needs a time budget and a fallback.
async function progressSummary() {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(300) });
    return `${(await res.json()).completed} lessons completed`;
  } catch (e) {
    return `progress unavailable (${e.name})`;
  }
}
console.log('sync:', await progressSummary());

// 2. Asynchronous: publish a fact and move on; consumers react in their own time.
const broker = new EventEmitter(); // stands in for Kafka or RabbitMQ
broker.on('lesson-completed', (event) => {
  setTimeout(() => console.log(`progress consumer: recorded lesson ${event.lessonId} for ${event.userId}`), 100);
});
broker.on('lesson-completed', (event) => {
  setTimeout(() => console.log(`stats consumer: counted a completion in ${event.topic}`), 200);
});

function completeLesson(userId, lessonId, topic) {
  broker.emit('lesson-completed', { userId, lessonId, topic }); // returns at once
  return 'saved';
}
console.log('async: request answered with', completeLesson('asha', 135, 'microservices'));

setTimeout(() => progress.close(), 1000);
```

Run `node calls.mjs`. Expected output:

```text
sync: progress unavailable (TimeoutError)
async: request answered with saved
progress consumer: recorded lesson 135 for asha
stats consumer: counted a completion in microservices
```

The synchronous caller gave up after 300 ms and degraded instead of hanging. The asynchronous request was
answered before either consumer ran.

## Practice and self-review
- Remove `AbortSignal.timeout(300)`. How long does `progressSummary` take now, and what happens to a busy caller?
- Add a third consumer that sends a certificate email. Which existing code did you have to change?
- A consumer receives `LessonCompleted` twice. Name one way that hurts, and one way to make it harmless.
- Classify each as a synchronous call, an event or a command: "show my progress", "a lesson was completed",
  "resize this uploaded image".

## References
- [gRPC: introduction](https://grpc.io/docs/what-is-grpc/introduction/)
- [OpenAPI Specification](https://spec.openapis.org/oas/latest.html)
- [AsyncAPI documentation](https://www.asyncapi.com/docs)
- [Apache Kafka: introduction](https://kafka.apache.org/intro)
