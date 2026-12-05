**Baseline:** interview loops as of December 2026; Java 21 and 25, Spring Boot 4.2, Spring AI 2.1. **Who this is
for:** Java engineers who want a role that mixes Java, Spring and generative AI, and want one plan that uses every
relevant track on this site.

A "Java AI engineer" builds the services around models: retrieval, orchestration, tool calls, evaluation, cost
control and operations, on the JVM. Interviewers test two things at once: are you a solid Java and Spring engineer,
and do you understand language models well enough to build something reliable with them?

## The rounds, and what each one tests

Loops vary by company. Ask the recruiter which rounds you'll have and how long each is. Most combine these:

| Round | What it tests | Prepare with |
|---|---|---|
| Recruiter or hiring-manager screen | Your story, motivation for AI, the level you're aiming at | Behavioral Interviews, steps 1 and 2 |
| Coding | Correct, clean Java under time pressure | Coding Interviews; Java Interviews, step 8 |
| Java deep dive | Collections, concurrency, the JVM, modern Java | Java Interviews; Java 8 to 25: Version and Functional Interviews |
| Spring round | Proxies, transactions, Boot auto-configuration, testing, Cloud | Spring Boot; Spring Interviews: Core, Boot, Batch and Cloud |
| GenAI round | Tokens, embeddings, RAG, evaluation, agents, and how Spring AI wraps them | LLMs; Vector Databases; Spring AI and GenAI Interviews |
| System design | Often an AI system: a RAG service, a support assistant | System Design Interviews; lesson 3 of this track |
| Take-home or pairing | Building a small service with tests | Lesson 4 of this track |
| Behavioural | Ownership, conflict, failure, influence | Behavioral Interviews, steps 1 to 4 |

## The skills map

Rate yourself from 1 (can't explain it) to 5 (could teach it) in each row, before week 1.

- **Java:** collections internals, generics, streams, concurrency, virtual threads, the JVM and GC, Java 8 to 25.
- **Spring:** dependency injection, proxies and `@Transactional`, Boot auto-configuration, testing, Batch, Cloud.
- **Model literacy:** tokens and context windows, attention at a high level, sampling, embeddings, fine-tuning
  versus RAG, why models hallucinate. Python reading fluency helps, because most papers and samples use it.
- **Applied GenAI:** prompt design, structured output, chunking, hybrid search, re-ranking, evaluation, tool
  calling, agents and their safety limits.
- **Production:** containers, Kubernetes probes, observability, cost and latency budgets, incident response.
- **Communication:** a story bank, a "why Java" answer, and trade-offs said out loud.

## The 12-week plan

About 8 to 10 hours a week. Each week: the lessons, then the named practice exercises, then one coding problem a day.

| Week | Focus | Lessons | Practice room |
|---|---|---|---|
| 1 | Core Java | Java Interviews, steps 1 to 4; Java 8 to 25: Version and Functional Interviews, steps 1 to 6 | Design an immutable Money type; Find the key a HashMap lost |
| 2 | Collections, generics, streams, coding | Java Interviews, steps 5 to 8; Coding Interviews, steps 1 to 4 | Build an order report with streams; Find the pair that adds up |
| 3 | Concurrency and modern Java | Java Interviews, step 9; Java, steps 11, 12 and 18 to 21; Java 8 to 25: Version and Functional Interviews, steps 7 to 9 | Make a counter thread-safe; Build a bounded producer-consumer; Unfreeze the credit transfers |
| 4 | JVM, production, stories | Java Interviews, steps 10, 12 and 13; Behavioral Interviews, steps 1 and 2 | Find a memory leak in a Java service. **Self-assessment 1** |
| 5 | Spring and Spring Boot | Spring Boot, steps 1 to 4; Java Interviews, step 11; Spring Interviews: Core, Boot, Batch and Cloud, steps 1 to 6 | Fix an N+1 query in Spring; Explain the transaction that didn't roll back |
| 6 | Spring in production | Spring Boot, steps 5 to 7; Spring Interviews: Core, Boot, Batch and Cloud, steps 7 to 9 | Find why learners can publish lessons; Design an API rate limiter |
| 7 | How models work | Transformers, steps 1 and 2; LLMs, steps 1 and 2; Machine Learning, step 3 | Evaluate a prompt change |
| 8 | Embeddings, vectors, RAG | Vector Databases, steps 1 to 4; LLMs, steps 3 and 5 | Build retrieval for a docs assistant; Fix a semantic search that quietly fails. **Self-assessment 2** |
| 9 | Spring AI and agents | Spring AI and GenAI Interviews, steps 1 to 8; LLMs, steps 6 and 7; lesson 2 of this track | Make a tool-using assistant safe; Defend Java over Python for an AI service |
| 10 | System design | System Design Interviews, steps 3 to 8; Spring AI and GenAI Interviews, steps 9 to 11; lesson 3 of this track | Design a production RAG service in Java; Cut a RAG service's model bill in half |
| 11 | Capstone and harder coding | Lesson 4 of this track; Coding Interviews, steps 5 to 8; Behavioral Interviews, steps 3 and 4 | Design an LRU cache; Migrate a Python RAG prototype to Spring; Write the evaluation plan for a RAG launch |
| 12 | Mock loops | Lesson 5 of this track, twice; the mock interviews that end the three tracks above (Java 8 to 25 step 10, Spring step 10, Spring AI step 12); your weakest week again | Bad answers in production since Tuesday. **Self-assessment 3** |

**Self-assessments.** At weeks 4, 8 and 12, re-score the skills map without notes: answer three random questions
from each area aloud, and score the answer, not your feeling. Anything at 2 or below goes back into the next week.
Week 12's assessment is a full mock loop; lesson 5 gives the rubric.

## How to study so it sticks

- **Say answers aloud.** Interviews are spoken. Record yourself, and check each answer has a definition, an
  example and a trade-off.
- **Run the worked examples.** Change one thing and predict the output before running it.
- **Keep a mistakes log.** One line per wrong answer, with the correct mechanism. Re-read it each Sunday.
- **Date your facts.** Model names, framework versions and Java preview statuses change every few months. Say "as
  of December 2026", and check the official page before the interview.

## Starter questions

**Q: What does a Java AI engineer do that a Java backend engineer doesn't?**
They build the systems around models: retrieval over company data, prompt and tool orchestration, evaluation, and
guardrails, with the same production discipline as any backend. Most don't train models; they integrate them.

**Q: Which rounds would you expect in a Java AI loop?**
A screen, coding, a Java deep dive, a Spring round, a GenAI round, system design (often an AI system), maybe a
take-home, and behavioural. Then say you'd confirm the exact list with the recruiter.

**Q: What's the difference between using a model and training one?**
Using one means calling a hosted API or an inference server with a prompt and getting tokens back. Training changes
its weights, which needs data, GPUs and ML expertise. This loop tests the first and expects literacy in the second.

## Beginner questions

**Q: You have 12 weeks. How do you split the time?**
Java and coding first (weeks 1 to 4), because every loop has them. Then Spring (5 and 6), then models, RAG and
Spring AI (7 to 9), then design, a capstone and mocks (10 to 12). Self-assess at weeks 4, 8 and 12, and move time
to weak areas.

**Q: Why do you want to move into AI?**
Be specific and honest: a problem you saw, something you built, what you learned and what you want to build next.
"It's the future" is weak. "Our support team spent hours searching wikis, so I built a retrieval prototype and
learned that evaluation is the hard part" is strong.

**Q: How do you prepare for a GenAI round if you've never shipped an AI feature?**
Build the capstone in lesson 4, measure it on a small golden set, and be ready to explain every design choice and
one thing that went wrong. A small, real project beats a list of course certificates.

## Intermediate questions

**Q: How do you know you're ready?**
By evidence, not hours: two full mock loops scored at "hire" or better, no skills-map area below 3, and a capstone
you can demo and defend. Lesson 5 has the rubric.

**Q: What would you leave out if you had only four weeks?**
Keep coding, Java concurrency, Spring proxies and transactions, RAG end to end and one system design. Skim Batch,
Cloud and model internals. Tell the interviewer what you haven't used, and reason from what you know.

**Q: How do you keep up when AI tools change every quarter?**
Learn the stable layer deeply (retrieval, evaluation, latency and cost trade-offs, failure modes) and treat
framework APIs and model names as details to look up. Follow official release notes, not summaries.

## Final-round questions

**Q: Explain your preparation plan to a hiring manager in two minutes.**
Name your starting point from the self-assessment, the order and why, the evidence you produced (capstone, mock
scores, practice exercises) and what you'd still learn on the job. That shows you can plan and measure your own
learning, which is exactly the job.

**Q: What would you build in your first 90 days as the team's Java AI engineer?**
First, an evaluation harness and a golden set for whatever exists. Then one narrow feature with clear metrics.
Then shared pieces: a model gateway with cost and rate limits, and tracing. Measurement first, because without it
every later change is a guess.

**Q: Where does Python fit in your plan?**
Reading fluency: papers, samples, evaluation notebooks and data-science colleagues' code are mostly Python. The
Python and Python Interviews tracks cover it. Production serving can stay in Java behind an HTTP contract.

## Worked example

Turn a week-4 self-assessment into next week's priorities. Save as `SelfAssessment.java`:

```java
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

public class SelfAssessment {
    record Area(String name, int score, String repeat) {}   // score: 1 (can't explain) to 5 (could teach it)

    public static void main(String[] args) {
        int week = 4;
        List<Area> areas = List.of(
            new Area("Core Java and collections", 4, "Java Interviews, steps 2 to 7"),
            new Area("Concurrency and virtual threads", 2, "Java Interviews, step 9; Java, steps 11, 12 and 18 to 21"),
            new Area("JVM and production debugging", 3, "Java Interviews, steps 10 and 12"),
            new Area("Coding round in Java", 2, "Coding Interviews, steps 3 and 4"),
            new Area("Behavioural stories", 1, "Behavioral Interviews, steps 1 and 2"));

        Map<String, List<Area>> plan = new LinkedHashMap<>();
        plan.put("repeat now", areas.stream().filter(a -> a.score() <= 2).toList());
        plan.put("review once", areas.stream().filter(a -> a.score() == 3).toList());
        plan.put("keep warm", areas.stream().filter(a -> a.score() >= 4).toList());

        double average = areas.stream().mapToInt(Area::score).average().orElse(0);
        System.out.printf(Locale.ROOT, "week %d self-assessment: average %.1f of 5%n", week, average);
        plan.forEach((bucket, list) -> {
            System.out.println(bucket + ":");
            list.forEach(a -> System.out.println("  " + a.name() + " (" + a.score() + ") -> " + a.repeat()));
        });
        boolean onTrack = plan.get("repeat now").size() <= 1 && average >= 3;
        System.out.println(onTrack ? "on track: start week 5" : "not yet: spend 3 extra days on 'repeat now' first");
    }
}
```

Run `java SelfAssessment.java`. Expected output:

```text
week 4 self-assessment: average 2.4 of 5
repeat now:
  Concurrency and virtual threads (2) -> Java Interviews, step 9; Java, steps 11, 12 and 18 to 21
  Coding round in Java (2) -> Coding Interviews, steps 3 and 4
  Behavioural stories (1) -> Behavioral Interviews, steps 1 and 2
review once:
  JVM and production debugging (3) -> Java Interviews, steps 10 and 12
keep warm:
  Core Java and collections (4) -> Java Interviews, steps 2 to 7
not yet: spend 3 extra days on 'repeat now' first
```

Replace the scores with your own after each self-assessment, and the areas with the ones for weeks 5 to 8.

## Practise it

**Practice:** Score the skills map today, without notes. Then adapt the 12-week table to your calendar: mark the
weeks you'll lose to work or travel, merge weeks rather than skipping self-assessments, and book your first full
mock loop (lesson 5) for week 12 now.

## References
- [Spring AI reference documentation](https://docs.spring.io/spring-ai/reference/)
- [JDK project: releases and schedules (OpenJDK)](https://openjdk.org/projects/jdk/)
- [Spring Boot reference documentation](https://docs.spring.io/spring-boot/)
