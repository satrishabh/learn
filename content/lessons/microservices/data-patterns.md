**Baseline:** Architecture concepts; the example runs on Node.js 24 with its built-in `node:sqlite` module.
**Prerequisites:** *Sync vs async communication*, and database transactions in *Databases & SQL*.

## What you will learn
You will keep each service's data private, publish events reliably with a transactional outbox, make consumers
safe against duplicates, and run a business process across services as a saga.

## A database per service
Each service owns its tables. Other services reach that data only through the owner's API or events, never
with SQL. Shared tables couple services through their schema: rename a column and an unknown number of other
services break. Several services can share one database *server*, as long as each one keeps to its own tables.

Owning data means two old tools are gone. You can't **join** across services, so a service keeps its own copy
of the fields it needs, updated from events. And you can't run one **ACID transaction** across services, which
is where the patterns below come in.

## The dual-write problem and the outbox
content-service must save a completion *and* tell other services about it. Two separate writes, one to the
database and one to the broker, can't be atomic:
- commit, then crash before publishing: the event is lost for ever;
- publish, then the commit fails: consumers react to something that never happened.

The **transactional outbox** fixes this with one write. In the *same* local transaction, insert the business
row and an `outbox` row describing the event. A **relay** reads unpublished outbox rows, sends them to the
broker, and marks them as sent. The relay can be a polling loop, or change data capture with a tool such as
Debezium, which reads the database's transaction log.

The relay can crash after sending but before marking, so it sends that row again. That's **at-least-once**
delivery, and it's the right trade: duplicates can be handled, lost events can't. Spring Modulith's event
publication registry, which this project's `core` uses, is an outbox of this kind.

## Idempotent consumers
An idempotent consumer gives the same result however many times it sees a message. The usual design: give
every event a unique ID, and in **one** transaction record the ID in a `processed_event` table with a unique
key *and* apply the effect. A duplicate hits the unique key, so the effect is skipped. Recording the ID in a
separate step reopens the gap the outbox closed.

## Sagas: a process across services
A **saga** splits a business process into local transactions, one per service. If a later step fails, earlier
steps are undone by **compensating** actions, which are new transactions such as a refund, not rollbacks:

```text
EnrolmentRequested -> ChargePayment -> GrantCourseAccess -> SendWelcome
                            ^                  | fails
                            +-- RefundPayment <+   and the enrolment ends as Cancelled
```

- **Choreography:** each service reacts to the previous service's event. It has no central part, but the flow
  is hard to see once it has more than a few steps.
- **Orchestration:** one orchestrator sends commands and tracks the state. The flow is explicit and easy to
  monitor, and the orchestrator must itself be durable. Workflow engines such as Temporal do this job.

Other users can see a saga's intermediate states, such as "payment taken, access not yet granted". Design the
states and the screens for them.

**CQRS** (command query responsibility segregation) takes the same events further: writes go to one model,
and read-optimised views, such as a learner dashboard, are built from events.

## Worked example
Two in-memory SQLite databases stand in for two services. Save as `outbox.mjs`:

```javascript
import { DatabaseSync } from 'node:sqlite';

// ---- content-service: its own database, with an outbox table ----
const content = new DatabaseSync(':memory:');
content.exec(`
  CREATE TABLE lesson_completion (user_id TEXT, lesson_id INTEGER, PRIMARY KEY (user_id, lesson_id));
  CREATE TABLE outbox (id INTEGER PRIMARY KEY, type TEXT NOT NULL, payload TEXT NOT NULL, published INTEGER DEFAULT 0);
`);

function completeLesson(userId, lessonId) {
  content.exec('BEGIN');
  try {
    content.prepare('INSERT INTO lesson_completion VALUES (?, ?)').run(userId, lessonId);
    content.prepare('INSERT INTO outbox (type, payload) VALUES (?, ?)')
      .run('LessonCompleted', JSON.stringify({ userId, lessonId }));
    content.exec('COMMIT'); // both rows, or neither
    console.log(`saved ${userId}/${lessonId} with its event`);
  } catch (e) {
    content.exec('ROLLBACK');
    console.log(`rejected ${userId}/${lessonId}: ${e.message}`);
  }
}

// ---- the relay: copies unpublished outbox rows to the broker ----
const broker = []; // stands in for a Kafka topic

function relay({ crashBeforeMarking = false } = {}) {
  const rows = content.prepare('SELECT id, type, payload FROM outbox WHERE published = 0 ORDER BY id').all();
  for (const row of rows) {
    broker.push({ eventId: row.id, type: row.type, ...JSON.parse(row.payload) });
    if (crashBeforeMarking) {
      console.log(`relay: sent event ${row.id}, then crashed before marking it`);
      return;
    }
    content.prepare('UPDATE outbox SET published = 1 WHERE id = ?').run(row.id);
    console.log(`relay: sent event ${row.id}`);
  }
}

// ---- progress-service: its own database, with an idempotent consumer ----
const progress = new DatabaseSync(':memory:');
progress.exec(`
  CREATE TABLE processed_event (event_id INTEGER PRIMARY KEY);
  CREATE TABLE completed_count (user_id TEXT PRIMARY KEY, n INTEGER NOT NULL);
`);

function consume(event) {
  progress.exec('BEGIN');
  const seen = progress.prepare('INSERT OR IGNORE INTO processed_event VALUES (?)').run(event.eventId);
  if (seen.changes === 0) {
    progress.exec('ROLLBACK');
    console.log(`consumer: skipped duplicate event ${event.eventId}`);
    return;
  }
  progress.prepare(`INSERT INTO completed_count VALUES (?, 1)
                    ON CONFLICT(user_id) DO UPDATE SET n = n + 1`).run(event.userId);
  progress.exec('COMMIT'); // the dedupe row and the effect commit together
  console.log(`consumer: applied event ${event.eventId}`);
}

completeLesson('asha', 136);
completeLesson('asha', 137);
completeLesson('asha', 136); // a retry of the first request
relay({ crashBeforeMarking: true });
relay(); // after the restart: event 1 is sent again
broker.forEach(consume);
const row = progress.prepare('SELECT n FROM completed_count WHERE user_id = ?').get('asha');
console.log(`asha has completed ${row.n} lessons`);
```

Run `node outbox.mjs`. Expected output:

```text
saved asha/136 with its event
saved asha/137 with its event
rejected asha/136: UNIQUE constraint failed: lesson_completion.user_id, lesson_completion.lesson_id
relay: sent event 1, then crashed before marking it
relay: sent event 1
relay: sent event 2
consumer: applied event 1
consumer: skipped duplicate event 1
consumer: applied event 2
asha has completed 2 lessons
```

The rejected retry left no outbox row, because its transaction rolled back. The relay crash duplicated event 1,
and the consumer absorbed it, so the count is right.

## Practice and self-review
- Move the outbox `INSERT` after `COMMIT`, in its own statement. Describe a crash that now loses an event.
- In `consume`, commit the `processed_event` row first and apply the effect in a second transaction. What can
  go wrong?
- Draw the enrolment saga as choreography: which service listens to which event?
- The relay sends events 1 and 2 at the same time from two threads. What could a consumer that needs order see?

## References
- [Microservices.io: transactional outbox](https://microservices.io/patterns/data/transactional-outbox.html)
- [Microservices.io: saga](https://microservices.io/patterns/data/saga.html)
- [Spring Modulith: working with application events](https://docs.spring.io/spring-modulith/reference/events.html)
- [Node.js: SQLite module](https://nodejs.org/api/sqlite.html)
