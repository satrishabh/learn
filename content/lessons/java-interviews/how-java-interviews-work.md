**Baseline:** Java 21. **Who this is for:** developers preparing for a Java backend interview at junior to senior level.

## What a Java interview checks

Most Java interview loops combine some of these rounds:

| Round | What it tests | Lessons in this track |
|---|---|---|
| Screening call | Core language: equality, strings, OOP, exceptions, collections | Steps 2 to 5 |
| Coding round | Solving a problem in clean, correct Java under time pressure | Step 8, and the Coding Interviews track |
| Java deep dive | Concurrency, the JVM, garbage collection, generics, streams | Steps 6, 7, 9 and 10 |
| Framework round | Spring, Spring Boot, JPA and how they behave at run time | Step 11 |
| Senior scenarios | Debugging production problems and defending design trade-offs | Step 12 |

The interviewer is rarely checking whether you memorised a definition. They want to know whether you understand
**why** Java behaves the way it does, so that you can predict behaviour you have not seen before and avoid bugs
in code you will write.

## Know which Java you are talking about

Java has changed a lot since Java 8, and interviewers notice when an answer is ten years out of date.

- **LTS releases:** 8, 11, 17, 21 and 25 (September 2025). Many companies run 17 or 21 in production. Java 26
  (March 2026) and 27 (September 2026) are non-LTS feature releases; the next LTS, Java 29, is planned for
  September 2027.
- **Java 8:** lambdas, streams, `Optional`, default methods.
- **Java 9 to 17:** modules, `var`, `List.of`, switch expressions, text blocks, records, sealed classes.
- **Java 21:** virtual threads, pattern matching for `switch` and record patterns, sequenced collections.
- **Java 25:** scoped values, module import declarations, compact source files with instance `main` methods, flexible constructor bodies, and compact object headers (opt-in).

When a detail depends on the version, say so: "Since Java 8, `HashMap` turns a long bucket into a tree", or "In
Java 21, a virtual thread can get pinned to its carrier inside a `synchronized` block".

## A structure for every answer

Use four short moves, and stop when the question is answered:

1. **Define it in one sentence.** Say what the thing is or does.
2. **Show it.** Give a tiny example, a line of code, or a diagram you would draw.
3. **Give the trade-off or trap.** When would you not use it? What goes wrong?
4. **Connect it to experience.** Mention a real bug, a measurement or a design choice, if you have one. If you
   don't, describe how you would verify it.

### Weak and strong answers to the same question

**Question:** "What is the difference between `HashMap` and `ConcurrentHashMap`?"

**Weak:** "`ConcurrentHashMap` is thread-safe and `HashMap` is not."

**Strong:** "`HashMap` is not safe to share between threads. Concurrent writes can lose updates or leave the map
inconsistent. `ConcurrentHashMap` allows many readers and writers at once. Since Java 8, it updates a bin using
compare-and-swap or a lock on the first node in that bin, not the whole map. It also gives atomic operations like
`merge` and `computeIfAbsent`, which matter because `get` then `put` is still a race even on a concurrent map.
It does not allow null keys or values, because `get` returning null must mean 'absent'. In a page-view counter I
replaced `get` and `put` with `merge(page, 1L, Long::sum)`, and the lost updates stopped."

The strong answer is longer, but every sentence carries a fact, a reason or evidence.

## When you don't know

Say what you do know, reason from it, and say how you would check. For example: "I haven't used `Phaser`, but
it's in `java.util.concurrent`, so I'd expect a reusable barrier like `CyclicBarrier`. I'd check the Javadoc for
whether parties can register dynamically." Interviewers reward honest reasoning far more than a confident guess
that turns out wrong.

## Practise it

**Practice:** Answer these three questions aloud, using the four moves, in under two minutes each. Record
yourself and check that each answer has a definition, an example and a trade-off.

1. Why should `equals` and `hashCode` be overridden together?
2. When would you choose an `ArrayList` over a `LinkedList`?
3. What does the `volatile` keyword guarantee, and what does it not?

## References
- [Java SE support roadmap (Oracle)](https://www.oracle.com/java/technologies/java-se-support-roadmap.html)
- [JDK release notes and features (OpenJDK)](https://openjdk.org/projects/jdk/)
