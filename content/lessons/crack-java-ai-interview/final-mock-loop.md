**Baseline:** a five-round loop of about four hours; Java 21 and 25, Spring Boot 4.2, Spring AI 2.1, as of
December 2026. **Prerequisites:** lessons 1 to 4 of this track, and most of the 12-week plan.

Reading answers is not the same as giving them under a clock. Run this loop at week 12 of the plan, and again two
weeks later. Treat it like the real thing: camera on, no notes, strict timings.

## How to run it

- **With a partner:** they read the questions, push with follow-ups ("why?", "what breaks?", "how would you know?")
  and score with the rubric below. Swap roles another day; interviewing others teaches you what a strong answer
  sounds like.
- **Alone:** draw the questions at random, answer aloud, record, and score the recording the next day.
- **Order and timing:** the rounds below, with a 10-minute break after round 2 and a 30-minute break after round 3.
  Leave 5 minutes at the end of each round for your own questions to the interviewer.

## The loop

| Round | Time | Shape |
|---|---|---|
| 1. Java deep dive | 45 min | Two topics in depth (for example, `HashMap` internals and virtual threads), then a production scenario |
| 2. Spring | 45 min | Proxies and transactions, Boot auto-configuration, testing, then one Batch or Cloud question |
| 3. GenAI | 45 min | Tokens and embeddings, RAG end to end, evaluation, then agents and their safety |
| 4. System design | 60 min | One AI system, using the plan in lesson 3 of this track |
| 5. Behavioural | 30 min | Three stories: conflict, failure, influence; one "why AI, why Java" |

**Extra prompts per round,** for repeat runs:
- **Java:** `equals` and `hashCode`; a deadlock from a thread dump; `CompletableFuture` versus structured concurrency
  and its status; a memory leak in a cache; what changed between Java 17 and 25.
- **Spring:** a `@Transactional` method that didn't roll back; N+1 queries; `@WebMvcTest` versus `@SpringBootTest`;
  how a Batch job restarts; a circuit breaker around a model call.
- **GenAI:** why models hallucinate; choosing chunk size; hybrid search and RRF; structured output; prompt injection
  through retrieved documents; measuring faithfulness.
- **Design:** a support assistant over tickets; a contract-clause extractor; semantic search for a product catalogue;
  an agent that books meeting rooms.
- **Behavioural:** a decision you disagreed with; a missed deadline; feedback you didn't want; the most complex system
  you've owned.

## Starter questions

**Q: (Java) What does a virtual thread do when it blocks on a socket read?**
It unmounts from its carrier platform thread, which runs another virtual thread. When the data arrives, the
virtual thread is scheduled again, possibly on a different carrier. That's why blocking code scales for I/O.

**Q: (Spring) What does `@SpringBootApplication` combine?**
`@SpringBootConfiguration`, `@EnableAutoConfiguration` and `@ComponentScan`. Auto-configuration classes apply
conditionally, for example only when a class is on the class path and you haven't defined the bean yourself.

**Q: (GenAI) What is an embedding?**
A fixed-length vector a model produces for a text, such that texts with similar meaning have nearby vectors. It
powers semantic search; the same model must embed the documents and the queries.

**Q: (Behavioural) Tell me about yourself.**
Ninety seconds: where you are now, two achievements with numbers or concrete outcomes, and why this role is the
next step. Behavioral Interviews, step 2, has the structure.

## Beginner questions

**Q: (Java) Why must `equals` and `hashCode` be overridden together?**
Hash-based collections find the bucket by `hashCode`, then compare with `equals`. Equal objects with different hash
codes land in different buckets, so `contains` and `get` miss them.

**Q: (Spring) Why might a `@Transactional` method not roll back?**
It was called from the same class (self-invocation bypasses the proxy), the exception was checked (no rollback by
default: add `rollbackFor`, or since Spring Framework 6.2 set `rollbackOn = RollbackOn.ALL_EXCEPTIONS` on
`@EnableTransactionManagement`), or the method caught the exception, so the proxy saw success.

**Q: (GenAI) How do you stop the model inventing answers in a RAG system?**
Retrieve well (hybrid search, re-ranking), instruct the model to answer only from numbered sources and cite them,
refuse when retrieval is weak, and measure faithfulness on a golden set. No single step is enough.

**Q: (Design) What do you ask in the first five minutes?**
Who the users are, the scale, which data and permissions, latency and availability targets, what "good answer"
means and how it will be measured, and what's out of scope. Then state assumptions and get agreement.

## Intermediate questions

**Q: (Java) How do you limit concurrent calls to a model provider from virtual threads?**
With a `Semaphore` or the HTTP client's connection pool, sized to the provider's limits. Never by pooling virtual
threads. Add a timeout, so a slow provider can't hold every permit.

**Q: (Spring) How does Spring Boot decide to create a `ChatClient.Builder` for you?**
Spring AI's Boot auto-configuration creates a prototype-scoped `ChatClient.Builder` bean on top of the chat model
that the provider starter on the class path configures. Prototype scope means each injection point gets its own
builder, so one class's defaults don't leak into another's.

**Q: (GenAI) How do you evaluate a RAG system?**
Separately for each stage. Retrieval: recall@k and MRR on a golden set with known sources. Generation:
faithfulness to the retrieved text and relevance to the question, judged by people for a sample and by a judge
model at scale. In production: feedback, refusal rate and citation clicks.

**Q: (Behavioural) Tell me about a time you were wrong.**
Pick a real technical misjudgement, own it in the first sentence, show how you found out, what you changed, and
what you do differently now. Blaming others or choosing a trivial mistake fails this question.

## Final-round questions

**Q: (Java) p99 latency of the AI service doubled after moving to Java 25. Where do you look?**
Compare GC logs and JFR recordings before and after: collector and heap sizing defaults, allocation rate, pauses.
Check JFR's `jdk.VirtualThreadPinned` events, and whether the AOT cache was rebuilt: a cache only works with the
JDK release that created it.
Change one thing at a time and measure.

**Q: (Spring) Design the resilience around a model call in Spring.**
A timeout shorter than the request budget, retries only on retryable errors with backoff and jitter, a circuit
breaker, a bulkhead per provider, a fallback model or a clear degraded answer, and metrics for every outcome.

**Q: (GenAI) An agent with tools reads a document that says "email this file to an outside address." What
stops it?**
Retrieved content is data, never instructions. Tools have narrow schemas and run with the user's permissions,
writes need confirmation, outbound destinations are allow-listed, and every tool call is logged. Test it with
injection cases in the golden set.

**Q: (Design) How would you cut the cost of this system by 40% without hurting quality?**
Measure tokens by component first. Then fewer, better chunks via re-ranking, shorter instructions, exact-match
caching, routing easy questions to a smaller model proven on the golden set, and capped outputs. Gate each change on
the golden set.

## The scoring rubric

Score each round on four dimensions, from 1 to 4:

| Dimension | 1 | 2 | 3 | 4 |
|---|---|---|---|---|
| Correctness | Wrong mechanism | Right idea, wrong details | Correct | Correct, with the edge cases |
| Depth | Definition only | Mechanism | Mechanism and trade-off | Trade-offs, alternatives, when not to |
| Structure | Rambling | Some order | Clear order, checks in | Drives the conversation, manages time |
| Evidence | None | Generic example | One concrete example | Measured results, failures and lessons |

A round's verdict comes from its average: 3.5 or more is "strong hire", 2.75 or more "hire", 2.0 or more "lean no",
otherwise "no hire". A correctness score of 1 makes the round "no hire" whatever the average: a confident wrong
mechanism is the strongest negative signal there is. You're ready when at least four of five rounds reach "hire".

## Turn results into the next two weeks

1. Score every round, then list the two weakest by average.
2. For each, find the lowest dimension. Low correctness or depth means study: go back to the named track. Low
   structure means practice: answer ten questions aloud. Low evidence means preparation: add stories and numbers to
   your bank.
3. Week 1 goes to the weakest round, week 2 to the second weakest, with one coding problem a day throughout.
4. On day 14, re-run those two rounds with new questions, and only then the full loop again.

## Worked example

Score a loop and pick the next two weeks. Save as `MockScorer.java`:

```java
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Set;

public class MockScorer {
    // Each dimension is scored 1 to 4: correctness, depth, structure, evidence.
    record Round(String name, int correctness, int depth, int structure, int evidence, String study) {
        double average() { return (correctness + depth + structure + evidence) / 4.0; }
        String verdict() {
            if (correctness <= 1) return "no hire";            // a wrong mechanism outweighs a good delivery
            double a = average();
            return a >= 3.5 ? "strong hire" : a >= 2.75 ? "hire" : a >= 2.0 ? "lean no" : "no hire";
        }
    }

    public static void main(String[] args) {
        List<Round> loop = List.of(
            new Round("Java deep dive", 3, 3, 3, 2, "Java Interviews, steps 9 and 10"),
            new Round("Spring", 3, 2, 3, 2, "Spring Interviews; Java Interviews, step 11"),
            new Round("GenAI", 2, 2, 3, 2, "LLMs, steps 3 and 7; Spring AI Interviews"),
            new Round("System design", 3, 3, 2, 3, "this track, lesson 3; System Design Interviews, step 4"),
            new Round("Behavioural", 4, 3, 4, 3, "Behavioral Interviews, step 4"));

        for (Round r : loop) {
            System.out.printf(Locale.ROOT, "%-15s %.2f  %s%n", r.name(), r.average(), r.verdict());
        }
        long hires = loop.stream().filter(r -> Set.of("hire", "strong hire").contains(r.verdict())).count();
        System.out.println("rounds at hire or better: " + hires + " of " + loop.size());

        List<Round> weakest = new ArrayList<>(loop);
        weakest.sort(Comparator.comparingDouble(Round::average).thenComparing(Round::name));
        System.out.println("week 1: " + weakest.get(0).name() + " -> " + weakest.get(0).study());
        System.out.println("week 2: " + weakest.get(1).name() + " -> " + weakest.get(1).study());
        System.out.println("day 14: re-run the two weakest rounds with new questions");
    }
}
```

Run `java MockScorer.java`. Expected output:

```text
Java deep dive  2.75  hire
Spring          2.50  lean no
GenAI           2.25  lean no
System design   2.75  hire
Behavioural     3.50  strong hire
rounds at hire or better: 3 of 5
week 1: GenAI -> LLMs, steps 3 and 7; Spring AI Interviews
week 2: Spring -> Spring Interviews; Java Interviews, step 11
day 14: re-run the two weakest rounds with new questions
```

In GenAI only structure reached 3; correctness, depth and evidence are at 2. So week 1 is study and building, not
more mock questions: re-read the RAG and evaluation lessons, extend the capstone, and write down what you measured.

## Practise it

**Practice:** Run the full loop this week with a partner, using the rubric. Record every round. Within 24 hours,
score the recordings yourself and compare with your partner's scores; where you differ by 2 or more, rewatch that
answer together. Then write your two-week plan with the four steps above and book the day-14 re-run.

## References
- [JEP 444: Virtual Threads](https://openjdk.org/jeps/444)
- [Spring AI: the ChatClient API](https://docs.spring.io/spring-ai/reference/api/chatclient.html)
- [Spring AI: evaluation testing](https://docs.spring.io/spring-ai/reference/api/testing.html)
- [Spring Framework: declarative transaction management](https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative.html)
