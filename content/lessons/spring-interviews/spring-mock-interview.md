**Baseline:** Spring Boot 4.2.0 (Spring Framework 7.1, Spring Batch 6.1), Spring Cloud 2026.0.0, Java 21. **Prerequisites:** steps 1 to 9 of this track. The Java Interviews track, step 13, has a general Java mock and a two-week plan; this one is Spring only.

## How to run the mock

Find a partner, or record yourself. Allow 60 minutes: 10 for starter, 15 for beginner, 15 for intermediate and
20 for final-round questions, then the worked example as a "predict the output" round. The interviewer reads a
question, waits, and after your answer asks one follow-up: "how does that work?" or "what goes wrong?". Score every
answer straight away with this rubric, then compare with the model answer.

| Score | The answer had |
|---|---|
| 0 | Nothing correct, or a confident wrong fact |
| 1 | A correct definition only |
| 2 | Definition plus the mechanism (proxy, filter chain, chunk transaction) and an example |
| 3 | All of that plus the trap or trade-off, and how you would verify it in code, tests or metrics |

Average the scores per tier. A strong mid-level candidate averages 2 or more in the first three tiers; a senior
candidate also averages 2.5 or more in the final round and never scores 0 on a fact. Any 0 points to the lesson
to repeat: the step number is in brackets after each question.

## Starter questions

**Q: What is a Spring bean, and who creates it? (step 1)**
An object whose creation, wiring and life cycle the `ApplicationContext` manages, declared by component scanning
or a `@Bean` method. A 3 adds that the container may hand out a proxy rather than your object, which is why
annotations such as `@Transactional` only work on calls through the injected reference.

**Q: Which property source wins: `application.properties`, an environment variable or a command-line argument? (step 2)**
The command-line argument, then the environment variable, then the file. A 3 mentions that profile-specific
files beat the plain file, that `SHOP_TIMEOUT` binds to `shop.timeout` through relaxed binding, and that you can
check the winner in the Actuator `env` endpoint.

**Q: What is a `JobInstance` in Spring Batch? (step 7)**
The job name plus its identifying parameters: one logical run, such as one day's file. A 3 explains that a failed
instance can be restarted, a completed one refuses to run again, and that this is how Batch prevents double
imports.

**Q: What does the release train mean in Spring Cloud? (step 8)**
A BOM that pins compatible versions of all Spring Cloud projects, tied to specific Spring Boot lines: 2026.0
(Paddington) is built on Boot 4.2. A 3 adds that a train mismatched with Boot is a classic cause of start-up
failures, so you upgrade them together.

## Beginner questions

**Q: A `@Value` field is null in a class you created with `new`. Why? (step 1)**
Spring never saw the object, so nothing injected it. Only beans created by the container get injection, proxies
and life-cycle callbacks. A 3 suggests constructor injection, so a missing dependency fails at compile time or
start-up instead of as a `NullPointerException`.

**Q: How do you return a consistent error body for every failure? (step 3)**
A `@RestControllerAdvice` returning `ProblemDetail` (RFC 9457), plus `spring.mvc.problemdetails.enabled=true` for
Spring's own exceptions. A 3 mentions stable `type` URIs, a trace ID property, and that exceptions thrown in
servlet filters never reach the advice.

**Q: Your repository method `findByEmail` returns a stale value right after an `@Modifying` update. Why? (step 4)**
The bulk update went straight to the database and bypassed the persistence context, which still holds the old
entity. Use `@Modifying(clearAutomatically = true)` or reload. A 3 adds a test that proves it.

**Q: Which tests would you write for a new REST endpoint? (step 6)**
A `@WebMvcTest` with `@MockitoBean` services for status codes, validation and security, plus a unit test for the
service logic. A 3 adds one `@SpringBootTest` on a random port with `RestTestClient`, and Testcontainers for the
query if it is non-trivial.

## Intermediate questions

**Q: How would you protect a slow downstream service from being overwhelmed by virtual threads? (step 9)**
Bound the concurrency: the connection pool, a semaphore, Framework 7's `@ConcurrencyLimit`, or a bulkhead. Add
timeouts and a circuit breaker. A 3 explains that virtual threads remove the old thread-pool limit, so the
pressure moves to whatever resource is still finite.

**Q: Explain why a JWT role change doesn't take effect immediately. (step 5)**
The resource server validates the token's signature and expiry locally and never asks the issuer again, so the
old roles live until the token expires. A 3 offers short lifetimes, permission checks against your own data, or
introspection for sensitive operations, with their costs.

**Q: When does a Spring Batch chunk step write duplicates after a restart? (step 7)**
When the writer's work wasn't part of the chunk transaction: a non-transactional resource, or, in Batch 6, a
step built without `.transactionManager(...)`, which defaults to a resourceless one. A 3 adds idempotent writes
(upserts) as a second line of defence.

**Q: Gateway Server WebFlux or Server Web MVC? (step 8)**
WebFlux suits a reactive, non-blocking stack and streaming; Web MVC suits teams on servlet Spring, and with virtual
threads it handles many concurrent requests with simple blocking code. A 3 names the starters and notes that
filters and predicates differ between the two, so pick one per gateway.

## Final-round questions

**Q: Walk me through everything that happens between `SpringApplication.run` and the first request being served. (steps 1 and 2)**
The environment is prepared from property sources and profiles; the context is created; bean definitions are
loaded from your configuration and then from the auto-configuration `.imports` files, filtered by conditions;
bean factory post-processors run; singletons are instantiated, injected, initialised and wrapped in proxies by
bean post-processors; the embedded server starts; runners run; readiness becomes `ACCEPTING_TRAFFIC`. A 3 links
each phase to a failure you have debugged.

**Q: Design a monthly statement run for 20 million accounts that must finish overnight and survive crashes. (steps 4, 7 and 9)**
A Spring Batch job keyed by the statement month, partitioned by account range, chunk steps with a JDBC repository,
idempotent writes, skip-and-report for bad accounts, and graceful stop on `SIGTERM` with restart from the last
chunk. Measure chunk size, monitor progress per partition, and alert on duration. A 3 covers how operators
recover a crashed execution (`JobOperator.recover` in Batch 6) and how the business confirms completeness.

**Q: Production has intermittent `UnexpectedRollbackException`s. Explain and fix. (step 4)**
A participating transactional method threw a runtime exception, the shared transaction was marked rollback-only,
and the caller caught the exception and tried to commit. The worked example reproduces it (Q3). A 3 decides
with the business whether the inner work should be independent (`REQUIRES_NEW`), optional (validate first), or
fatal (let it propagate).

**Q: Which three Spring Boot 4 changes would you highlight to a team planning the upgrade? (step 2)**
Modular starters and test starters (`spring-boot-starter-webmvc`, `-test` companions, `@MockitoBean`), Jackson 3
with `tools.jackson` packages, and the Framework 7 features: API versioning, HTTP service clients and JSpecify
null safety. A 3 adds the plan: upgrade to 3.5 first, fix deprecations, use the classic starters as a bridge,
and run the full test suite and a canary.

## Worked example

Predict all four output lines on paper before you run this; each one is an interview favourite. Generate a
Spring Boot 4.2 project named `mock` with **JDBC API** (`spring-boot-starter-jdbc`) and **H2 Database**, and
replace the generated application class.

Save as `src/main/java/com/example/mock/MockApplication.java`:

```java
package com.example.mock;

import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.annotation.Bean;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionalEventListener;

@SpringBootApplication
public class MockApplication {
    public static void main(String[] args) {
        SpringApplication.run(MockApplication.class, args).close();
    }

    @Bean
    ApplicationRunner rounds(Ledger ledger, Checkout checkout, JdbcClient jdbc) {
        return args -> {
            jdbc.sql("create table entry(note varchar(40))").update();
            String[] notes = {"checked", "checked+rollbackFor", "outer catches inner"};
            for (int q = 0; q < notes.length; q++) {
                String outcome;
                try {
                    switch (q) {
                        case 0 -> ledger.recordThenFailChecked(notes[q]);
                        case 1 -> ledger.recordThenFailCheckedRollingBack(notes[q]);
                        default -> checkout.placeOrder(notes[q]);
                    }
                    outcome = "returned normally";
                } catch (Exception e) {
                    outcome = "threw " + e.getClass().getSimpleName();
                }
                int rows = jdbc.sql("select count(*) from entry where note = ?").param(notes[q]).query(Integer.class).single();
                System.out.printf("Q%d %-20s %s, rows kept: %d%n", q + 1, notes[q], outcome, rows);
            }
        };
    }
}

class PaymentDeclined extends Exception {
    PaymentDeclined() { super("declined"); }
}

record EntryRecorded(String note) {}

@Service
class Ledger {
    private final JdbcClient jdbc;
    private final ApplicationEventPublisher events;
    Ledger(JdbcClient jdbc, ApplicationEventPublisher events) { this.jdbc = jdbc; this.events = events; }

    void insert(String note) {
        jdbc.sql("insert into entry(note) values (?)").param(note).update();
        events.publishEvent(new EntryRecorded(note));
    }

    @Transactional
    public void recordThenFailChecked(String note) throws PaymentDeclined {
        insert(note);
        throw new PaymentDeclined();
    }

    @Transactional(rollbackFor = PaymentDeclined.class)
    public void recordThenFailCheckedRollingBack(String note) throws PaymentDeclined {
        insert(note);
        throw new PaymentDeclined();
    }

    @Transactional
    public void reserveStock(String note) {
        throw new IllegalStateException("out of stock");
    }
}

@Service
class Checkout {
    private final Ledger ledger;
    Checkout(Ledger ledger) { this.ledger = ledger; }

    @Transactional
    public void placeOrder(String note) {
        ledger.insert(note);
        try {
            ledger.reserveStock(note);            // joins this transaction, then throws
        } catch (IllegalStateException e) {
            // "handled": carry on and commit
        }
    }
}

@Component
class Mailer {
    @TransactionalEventListener                   // AFTER_COMMIT by default
    void on(EntryRecorded event) {
        System.out.println("   mail sent for " + event.note());
    }
}
```

Build with `./mvnw -q package -DskipTests`, then run
`java -jar target/mock-0.0.1-SNAPSHOT.jar --spring.main.banner-mode=off --logging.level.root=off`.

Expected output:

```text
   mail sent for checked
Q1 checked              threw PaymentDeclined, rows kept: 1
Q2 checked+rollbackFor  threw PaymentDeclined, rows kept: 0
Q3 outer catches inner  threw UnexpectedRollbackException, rows kept: 0
```

Score one point per line you predicted, and a bonus point for explaining each:
- **Q1:** a checked exception doesn't roll back by default, so the row was committed, and only then did the
  `@TransactionalEventListener` send the mail.
- **Q2:** `rollbackFor` made the same exception roll back, so no row and no mail.
- **Q3:** `reserveStock` joined the transaction and marked it rollback-only; catching the exception didn't undo
  that, and the commit became a rollback with `UnexpectedRollbackException`. No mail, because nothing committed.

## Practise it

**Practice:** Run the full mock with a partner, score it with the rubric, and list every answer below 2 with the
lesson to repeat. Then change `reserveStock` to `@Transactional(propagation = Propagation.REQUIRES_NEW)`, predict
the Q3 line, and run it again.

## References
- [Spring Framework: rolling back a declarative transaction](https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/rolling-back.html)
- [Spring Framework: transaction-bound events](https://docs.spring.io/spring-framework/reference/data-access/transaction/event.html)
- [Spring Framework: transaction propagation](https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/tx-propagation.html)
- [Spring Boot 4.0 release notes](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.0-Release-Notes)
