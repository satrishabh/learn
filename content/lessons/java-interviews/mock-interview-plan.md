**Baseline:** Java 21. **Prerequisites:** the earlier steps in this track.

Reading answers isn't the same as giving them. This lesson is a 45-minute mock interview you can run alone or
with a friend, a way to score it, and a two-week plan.

## How to run the mock

- Set a timer and answer **aloud**. If you can, record yourself, or ask a friend to read the questions and use
  the notes below to probe.
- Don't look anything up. When you're unsure, reason aloud and say how you'd check. That's part of the test.
- After each answer, score it straight away, using the rubric below.

## Part 1: core Java (10 minutes)

| Question | A strong answer mentions |
|---|---|
| What happens if you override `equals` but not `hashCode`? | The contract; the bucket lookup; equal keys not found in a `HashMap` or `HashSet` |
| Is Java pass-by-reference? | Pass-by-value of references; the method can change the object but not the caller's variable |
| How do you make a class immutable? | `final` class, `private final` fields, no setters, defensive copies; records are shallowly immutable |
| Checked or unchecked exceptions? | Recoverable vs programming error; lambdas; keeping the cause; never swallowing |

## Part 2: collections and streams (10 minutes)

| Question | A strong answer mentions |
|---|---|
| How does `HashMap` work? | Hash spreading, index by mask, `equals` on collision, resize at 0.75; since Java 8, a bin becomes a tree on its 9th entry once the table has 64 buckets |
| `ArrayList` or `LinkedList`? | O(1) index vs O(n); cache locality; `LinkedList` rarely wins; `ArrayDeque` for queues |
| What's lazy about streams? | Intermediate vs terminal operations; one element at a time; short-circuiting; single use |
| What does PECS mean? | `extends` for producers, `super` for consumers; `Collections.copy`; invariance |

## Part 3: concurrency and the JVM (15 minutes)

| Question | A strong answer mentions |
|---|---|
| What does `volatile` guarantee? | Visibility and ordering; happens-before; not atomicity of `++` |
| How would you prevent a deadlock? | The four conditions; lock ordering; `tryLock` with timeout; thread dumps |
| When do virtual threads help? | Many blocking I/O tasks; not CPU-bound work; don't pool; limit scarce resources; pinning in Java 21 |
| The heap keeps growing. What do you do? | GC logs after full GC; heap dump; dominator tree; path to GC roots; common leak causes |

## Part 4: Spring and a scenario (10 minutes)

| Question | A strong answer mentions |
|---|---|
| Why didn't my `@Transactional` method roll back? | Proxies; self-invocation; checked exceptions don't roll back by default; swallowed exceptions |
| What is the N+1 problem? | Lazy relations in a loop; `join fetch`, `@EntityGraph` or batch size; counting queries in a test |
| Requests are slow but CPU is low. Walk me through it. | Threads waiting; thread dump; pool exhaustion; timeouts; bulkheads; mitigate first |

## Score each answer

| Score | Meaning |
|---|---|
| 0 | Wrong, or no answer |
| 1 | A correct definition, but no example and no trade-off |
| 2 | Correct, with an example or the mechanism behind it |
| 3 | Correct, with the mechanism, a trade-off or trap, and when you'd use it |

Fifteen questions give a maximum of 45. The total matters less than the pattern: a run of 1s in one part tells you
what to study next. Your self-score isn't an interview result. It's a way to choose what to practise.

## A two-week plan

Each day takes about an hour: read one lesson, run its worked example, and answer its practice question aloud.

| Day | Study | Practise |
|---|---|---|
| 1 | How Java interviews work (step 1) | Record three answers using the four moves |
| 2 | Equality, strings and pass-by-value (step 2) | Practice exercise: the key lost in a `HashMap` |
| 3 | OOP and immutability (step 3) | Practice exercise: an immutable `Money` type |
| 4 | Exceptions (step 4) | The file-to-database exception review, then the practice exercise: the exception `close()` swallowed |
| 5 | Collections internals (step 5) | Build the `LinkedHashMap` LRU cache |
| 6 | Generics (step 6) | Practice exercise: a generic copy method with the right wildcards |
| 7 | Rest, or redo the weakest day so far | Mock interview Parts 1 and 2 |
| 8 | Streams and `Optional` (step 7) | Practice exercise: order report with streams |
| 9 | Coding rounds (step 8) | Two Coding Interviews exercises, solved in Java |
| 10 | Concurrency (step 9) | Practice exercise: a bounded producer-consumer |
| 11 | JVM and GC (step 10) | Practice exercise: p99 spikes from a GC log |
| 12 | Spring and Spring Boot (step 11) | Practice exercise: the transaction that didn't roll back |
| 13 | Production scenarios (step 12) | Practice exercise: a memory leak, or why virtual threads exhausted the database |
| 14 | The full mock interview | Compare your scores with day 7, and choose next week's focus |

## Practise it

**Practice:** Run the full mock interview now, before you study, and keep your scores. Run it again on day 14.
Pick the three lowest-scoring questions and write one improved answer for each.

## References
- [Java SE 21 API documentation](https://docs.oracle.com/en/java/javase/21/docs/api/)
- [Java Language Specification, SE 21](https://docs.oracle.com/javase/specs/jls/se21/html/)
