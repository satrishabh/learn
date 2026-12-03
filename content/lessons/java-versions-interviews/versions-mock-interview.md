**Baseline:** Java 8 to 25, as of December 2026. The example runs on Java 21 or 25. **Prerequisites:** the other lessons in this topic. The Java Interviews track, step 13, has a general Java mock; this one covers versions and functional interfaces only.

This is a 45-minute mock interview in four tiers, a predict-the-output round and a scoring rubric. Run it before you study the topic and again afterwards.

## How to run it

- Answer **aloud**, with a timer: about 2 minutes per Starter or Beginner question, 3 per Intermediate and 5 per Final-round question.
- Don't look anything up. If you're unsure of a release number, say what you know and how you'd check ("I'd open the JEP page").
- Score each answer straight away with the rubric, then compare with the model answer below it.
- With a partner: they read the questions, and probe with "which release?", "final or preview?" and "what breaks?".

## The rubric

| Score | Meaning |
|---|---|
| 0 | Wrong, or no answer |
| 1 | Correct idea, but no version, no example and no trade-off |
| 2 | Correct, with the release (and preview history where it matters) and an example |
| 3 | All of that, plus the mechanism or a trap, and when you would or wouldn't use it |

Weight the tiers: Starter ×1, Beginner ×1, Intermediate ×2, Final-round ×3. Twenty questions give a maximum of 3 × (5 + 5 + 2 × 5 + 3 × 5) = 105. As a guide for your own practice, not a hiring bar: below 50% means relearn the facts; 50% to 75% means practise explaining mechanisms; above 75% means work on design answers and stories. **Any wrong release number on a headline feature costs the whole point for that answer**, because interviewers notice it more than anything else.

## Starter questions

**Q: Which Java releases are LTS, and what is the next one?**
8, 11, 17, 21 and 25, according to Oracle's roadmap, which plans the next LTS, Java 29, for September 2027. Feature releases come every March and September. A strong answer adds that LTS is a vendor support commitment.

**Q: What is a functional interface? Name four from `java.util.function`.**
An interface with exactly one abstract method, which a lambda can implement. `Predicate<T>` (T → boolean), `Function<T, R>` (T → R), `Consumer<T>` (T → nothing) and `Supplier<T>` (nothing → T). Bonus: `@FunctionalInterface` makes the compiler check it.

**Q: What does `var` do, and since when?**
Local-variable type inference, Java 10 (JEP 286). The type is still static and fixed at compile time. Only for local variables with initialisers, not fields or parameters.

**Q: What is a record, and in which release did it become final?**
A final, shallowly immutable data carrier with generated constructor, accessors, `equals`, `hashCode` and `toString`. Preview in 14 and 15, final in 16 (JEP 395), so 17 is the first LTS with records.

**Q: What is a virtual thread?**
A JVM-scheduled thread that releases its carrier platform thread while it blocks. Previews in 19 and 20, final in 21 (JEP 444). For many blocking I/O tasks, not for CPU-bound work.

## Beginner questions

**Q: What is the difference between `andThen` and `compose` on `Function`?**
`f.andThen(g)` applies f, then g. `f.compose(g)` applies g, then f. With `plusOne` and `twice` on 5: 12 versus 11.

**Q: Why can't a lambda modify a local variable?**
It captures the value, and the variable must be effectively final, so the copy and the original can't disagree, even if the lambda runs later on another thread. Fields can be modified, which is a source of shared-state bugs.

**Q: What does `List.of` do differently from `new ArrayList<>()`?**
It's unmodifiable, rejects `null` elements, and even `contains(null)` throws `NullPointerException`. Java 9, JEP 269.

**Q: What is `yield` in a switch expression?**
The way a block on the right of an arrow returns the switch's value (switch expressions final in 14, JEP 361). `return` would leave the method instead.

**Q: What does `Stream.toList()` return, and since when?**
An unmodifiable list, since Java 16. `Collectors.toList()` makes no mutability promise. Swapping one for the other breaks code that adds to the result.

## Intermediate questions

**Q: How do you call a method that throws `IOException` from inside `stream().map(...)`?**
The function interfaces don't declare checked exceptions. Wrap and rethrow as `UncheckedIOException` keeping the cause, or write a `ThrowingFunction` with an adapter, or handle the error per element and return a result type. Never swallow it.

**Q: Why might a pattern `switch` over a sealed interface stop compiling after a change?**
It's exhaustive with no `default`, so adding a permitted subtype makes it incomplete. That is the design goal (sealed classes 17, pattern `switch` 21). A guarded case after an unguarded one of the same type is also an error, because it's dominated.

**Q: What changed for virtual threads between 21 and 24?**
In 21, blocking inside `synchronized` pinned the virtual thread to its carrier. JEP 491 in Java 24 removed that pinning for `synchronized` and `Object.wait`. Some pinning remains, such as through native frames.

**Q: A service moved from 8 to 17 and fails with `InaccessibleObjectException`. Explain and fix.**
JDK internals have been strongly encapsulated by default since 16, and 17 removed `--illegal-access` (JEPs 396, 403). Upgrade the library doing deep reflection. A narrow `--add-opens` for the named package is a temporary, documented fallback.

**Q: `Duration.ofDays(1)` or `Period.ofDays(1)` for "same time tomorrow"?**
`Period`, which is calendar-based and keeps the local time. `Duration` is exactly 24 hours, so across a daylight-saving change it moves the clock time. Java 8, JEP 150.

## Final-round questions

**Q: Your platform is on Java 11 and Spring Boot 2. Plan the move to Java 25.**
Framework first: Spring Boot 3 or 4 means Java 17 or later and the `jakarta` namespace (a Jakarta EE change, not a JDK one). Scan with `jdeps --jdk-internals` and `jdeprscan --for-removal`. Clean JVM flags (CMS, PermSize, old GC logging). Add a Java 25 CI job, then roll out per service behind canaries, comparing latency, GC and errors. Keep a rollback image.

**Q: Which Java 25 features would you use in production now, and which not?**
Final and useful: scoped values (JEP 506) for request context, flexible constructor bodies (513), module imports (511) in small tools, gatherers (24) and the FFM API (22), and the AOT cache (483, 514, 515) for start-up. Compact source files (512) are mainly for teaching and scripts. Not yet: structured concurrency and primitive patterns, which are still previews.

**Q: Design request-context propagation for a service using virtual threads.**
A `ScopedValue<RequestContext>` bound once at the entry point. Work forked with `StructuredTaskScope` inherits it (a preview API in 25, so mention the risk). Work submitted to plain executors must receive the context explicitly. Compared with `ThreadLocal`: immutable, no leaks between requests, cheap for many threads.

**Q: Review this rule engine: `List<Predicate<Order>>` combined with `reduce(Predicate::and)`.**
It works, but a failure is one `false` with no reason, so add named rules that return a result. Order the rules cheap and selective first, because `and` short-circuits. Keep predicates pure. An empty list reduces to `Optional.empty()`, so decide whether "no rules" means accept or reject.

**Q: An interviewer insists records were introduced in Java 14. How do you respond?**
Agree on the facts and add precision: "They first appeared as a preview in 14 (JEP 359), previewed again in 15, and became final in 16 (JEP 395). In production I'd say Java 16, or 17 as the first LTS." Correct the detail without arguing, and offer the source.

## Worked example

This is the predict-the-output round. Save as `PredictTheOutput.java`, read it, and write down what each line prints **before** you run it. Score 1 point per correct line, 8 in total.

```java
import java.util.*;
import java.util.function.*;
import java.util.stream.*;

public class PredictTheOutput {
    sealed interface Event permits Login, Purchase {}
    record Login(String user) implements Event {}
    record Purchase(String user, int pence) implements Event {}

    static int calls = 0;
    static String expensiveDefault() { calls++; return "default"; }

    public static void main(String[] args) {
        // Q1 (Java 8): orElse or orElseGet?
        Optional<String> name = Optional.of("asha");
        name.orElse(expensiveDefault());
        name.orElseGet(PredictTheOutput::expensiveDefault);
        System.out.println("Q1 " + calls);

        // Q2 (Java 8): composition order
        Function<String, String> trim = String::trim;
        Function<String, Integer> length = String::length;
        System.out.println("Q2 " + trim.andThen(length).apply("  hi  "));

        // Q3 (Java 8): laziness
        List<String> seen = new ArrayList<>();
        Stream.of("a", "bb", "ccc").peek(seen::add).filter(s -> s.length() > 1);
        System.out.println("Q3 " + seen);

        // Q4 (Java 9/16): which lists can change?
        List<Integer> a = Stream.of(1, 2).collect(Collectors.toList());
        List<Integer> b = Stream.of(1, 2).toList();
        a.add(3);
        String q4;
        try { b.add(3); q4 = "both mutable"; } catch (UnsupportedOperationException e) { q4 = "toList() is unmodifiable"; }
        System.out.println("Q4 " + a + " " + q4);

        // Q5 (Java 14): no fall-through with arrows
        int code = 2;
        String label = switch (code) { case 1, 2 -> "low"; case 3 -> "mid"; default -> "high"; };
        System.out.println("Q5 " + label);

        // Q6 (Java 21): pattern order and guards
        List<Event> events = List.of(new Login("ravi"), new Purchase("asha", 50_000), new Purchase("meera", 300));
        String q6 = events.stream().map(e -> switch (e) {
            case Purchase(var user, var pence) when pence >= 10_000 -> "review " + user;
            case Purchase p -> "ok " + p.user();
            case Login(var user) -> "hello " + user;
        }).collect(Collectors.joining("; "));
        System.out.println("Q6 " + q6);

        // Q7 (Java 21): sequenced views are live
        List<String> list = new ArrayList<>(List.of("x", "y"));
        List<String> reversed = list.reversed();
        list.add("z");
        System.out.println("Q7 " + reversed);

        // Q8 (Java 8): boxing in a functional interface
        BiFunction<Integer, Integer, Boolean> same = (x, y) -> x == y;
        System.out.println("Q8 " + same.apply(127, 127) + " " + same.apply(1000, 1000));
    }
}
```

Run `java PredictTheOutput.java`. Expected output:

```text
Q1 1
Q2 2
Q3 []
Q4 [1, 2, 3] toList() is unmodifiable
Q5 low
Q6 hello ravi; review asha; ok meera
Q7 [z, y, x]
Q8 true false
```

The explanations: **Q1** `orElse` evaluates its argument even when a value is present; `orElseGet` doesn't. **Q2** trim first, then length. **Q3** no terminal operation, so `peek` never ran. **Q4** `Collectors.toList()` happens to give an `ArrayList`, while `Stream.toList()` is unmodifiable. **Q5** `case 1, 2` is one label, with no fall-through. **Q6** the guarded `Purchase` case is tried first. **Q7** `reversed()` is a live view. **Q8** the lambda compares `Integer` references: 127 comes from the `Integer` cache and 1000 doesn't, with default JVM settings.

## Practise it

**Practice:** Run the full mock now and record your weighted score per tier. Study the three lowest-scoring questions using the lesson for that release, then rerun the mock a week later. For every answer that scored 2, write the one sentence (a mechanism or trap) that would have made it a 3.

## References
- [JDK project releases (OpenJDK)](https://openjdk.org/projects/jdk/)
- [Oracle Java SE support roadmap](https://www.oracle.com/java/technologies/java-se-support-roadmap.html)
- [JEP 395: Records](https://openjdk.org/jeps/395)
- [JEP 444: Virtual Threads](https://openjdk.org/jeps/444)
