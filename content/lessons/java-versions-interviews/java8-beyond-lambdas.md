**Baseline:** Java 8 features, explained as they behave on Java 21; later additions are marked with their release. **Prerequisites:** the previous lesson, and the Java Interviews track, step 7, which covers stream laziness, `map` versus `flatMap`, `toMap` duplicates and `orElse` versus `orElseGet`. This lesson doesn't repeat those.

"Java 8 interview questions" means more than lambdas. Interviewers also ask about default methods, `Optional` design, `java.time` and how collectors work. Many codebases still compile with Java 8 idioms, so these questions stay common.

## What else Java 8 brought

| Feature | JEP | Interview angle |
|---|---|---|
| Default and static interface methods | 126 | Interface evolution, the diamond problem |
| Streams | 107 | Laziness, collectors, parallelism |
| `java.time` | 150 | Immutable, thread-safe dates; `Duration` versus `Period` |
| PermGen removed, Metaspace added | 122 | Class metadata now lives in native memory |
| `CompletableFuture` and other concurrency updates | 155 | Composing async work |
| `Base64` | 135 | A standard encoder at last |
| Nashorn JavaScript engine | 174 | Removed again in Java 15 (JEP 372) |

## Default methods and the diamond problem

Default methods let an interface add a method without breaking every implementation. That is how Java 8 added `Iterable.forEach`, `Collection.stream` and `Map.getOrDefault` to interfaces that millions of classes already implemented.

When two inherited methods clash, three rules decide (JLS 8.4.8 and 9.4.1):
1. **Classes win.** A method from the class or a superclass beats any interface default.
2. **The more specific interface wins.** If `B extends A` and both define the default, `B`'s is chosen.
3. **Otherwise it's a compile error**, and the class must override the method. It can call a chosen parent with `Walker.super.move()`.

Also remember:
- **Static interface methods are not inherited.** You call `Logger.tag()`, never `Duck.tag()` or `duck.tag()`.
- A default method **can't** override `equals`, `hashCode` or `toString`: it's a compile error, because the class rule would make it useless.
- Java 9 added **private interface methods** (JEP 213), so defaults can share helper code.

## `Optional`, used as designed

The Javadoc says `Optional` is "primarily intended for use as a method return type where there is a clear need to represent 'no result'". So:
- `Optional.of(null)` throws `NullPointerException`. Use `ofNullable` for values that may be null.
- `map` turns a `null` result into an empty `Optional`, which makes chains like `customer.map(Customer::address).map(Address::city)` safe.
- `flatMap` is for functions that already return `Optional`, so you don't get `Optional<Optional<T>>`.
- A variable of type `Optional` should never itself be `null`.
- `Optional` is a **value-based class**: don't compare instances with `==` or synchronise on them. It isn't `Serializable`, which is one reason not to use it for fields.
- Later releases added `or`, `ifPresentOrElse` and `stream` (9), no-argument `orElseThrow` (10) and `isEmpty` (11).

## `java.time` in five facts

- Every type is **immutable and thread-safe**. `DateTimeFormatter` can be a shared constant. `SimpleDateFormat` can't, because it keeps mutable state while formatting.
- `LocalDate`, `LocalTime` and `LocalDateTime` have **no time zone**. `ZonedDateTime` has a zone and its daylight-saving rules. `Instant` is a point on the UTC time-line.
- `Duration` measures **exact time** (seconds and nanoseconds). `Period` measures **calendar units** (years, months, days). Adding a day across a daylight-saving change gives different answers.
- Months run 1 to 12, unlike `Calendar`'s 0 to 11. `LocalDate.of(2026, 1, 31).plusMonths(1)` is 28 February: the day is clamped to the month's last day, not rolled over.
- In patterns, `uuuu` is the year, while `yyyy` is year-of-era. They differ for years before 1 AD, and `ResolverStyle.STRICT` needs an era with `yyyy`.

## Starter questions

**Q: Why were default methods added?**
To evolve interfaces without breaking implementations. Before Java 8, adding `stream()` to `Collection` would have broken every class that implemented it. A default method gives a body that existing classes inherit.

**Q: What is the difference between `Optional.of` and `Optional.ofNullable`?**
`of` requires a non-null value and throws `NullPointerException` otherwise, so it documents "this can't be null here". `ofNullable` returns an empty `Optional` for `null`.

**Q: Why is `java.time` better than `Date` and `Calendar`?**
Its types are immutable and thread-safe, months are numbered from 1, and it separates concepts the old API mixed up: a date with no zone, an instant, a zoned date-time, a duration, a period. `java.util.Date` is mutable and is really an instant with a misleading `toString`.

## Beginner questions

**Q: A class implements two interfaces that both define `default String move()`. What happens?**
It doesn't compile until the class overrides `move()`. In the override it can pick one parent with `Walker.super.move()` or combine both, as the example does. If one of the interfaces extends the other, the more specific one wins and there's no error.

**Q: Should `Optional` be used for a field or a method parameter?**
No. As a parameter it forces callers to wrap values, and the caller can still pass `null` for the `Optional` itself. As a field it adds an object per instance and isn't serialisable. Use a nullable field with a getter that returns `Optional`, or overloads for optional parameters.

**Q: What does `partitioningBy` return that `groupingBy` doesn't?**
A `Map<Boolean, ...>` that always has both keys, `true` and `false`, even when one side is empty. `groupingBy` on a boolean classifier creates only the keys it sees.

## Intermediate questions

**Q: What does a `Collector` consist of?**
Four functions and some characteristics: a `supplier` that creates the mutable container, an `accumulator` that adds one element, a `combiner` that merges two containers (used by parallel streams), and a `finisher` that converts the container to the result. Characteristics such as `IDENTITY_FINISH`, `UNORDERED` and `CONCURRENT` let the stream skip work. `Collector.of(...)` builds one from lambdas.

**Q: Why does `Collectors.toMap` throw `NullPointerException` for a null value?**
It rejects `null` values: the two-argument form checks each value with `Objects.requireNonNull`, and the forms with a merge function call `Map.merge`, which also rejects `null`. Filter out nulls first, or collect with `collect(HashMap::new, (m, x) -> m.put(...), Map::putAll)` if `null` values are genuinely allowed.

**Q: A meeting is "tomorrow at 12:00" in London, created on 28 March 2026. Is that `plus(Period.ofDays(1))` or `plus(Duration.ofDays(1))`?**
`Period.ofDays(1)`, which keeps the local time at 12:00. UK clocks went forward on 29 March 2026, so that day had 23 hours and `Duration.ofDays(1)`, exactly 24 hours, lands at 13:00. Use `Period` for human calendar arithmetic and `Duration` for elapsed time such as timeouts.

**Q: Why can an interface `static` method not be called through an implementing class?**
Because static interface methods aren't inherited (JLS 8.4.8). If they were, a class implementing two interfaces with the same static method would have an ambiguity that nothing could resolve. Calling through the interface name keeps it explicit.

## Final-round questions

**Q: You're designing a library interface in Java 21. When do you add a default method, and when is it a mistake?**
Add one when there is a sensible behaviour expressible with the other interface methods, as `List.sort` is. It's a mistake when the default would be wrong for some implementations, such as a thread-safe collection whose default isn't atomic, or when it hides a required decision. `Map.putIfAbsent`'s default isn't atomic, which is why `ConcurrentHashMap` overrides it.

**Q: A service stores `LocalDateTime` in the database and runs in three regions. What goes wrong, and what do you change?**
A `LocalDateTime` has no zone, so "10:00" written in Mumbai and read in London means two different instants, and daylight-saving gaps create times that never happened. Store an `Instant`, or a timestamp with time zone, in UTC. Convert to a `ZonedDateTime` only for display. Keep a `LocalDate` for genuinely zone-free facts like a birthday.

**Q: When would you write a custom `Collector`?**
When the same aggregation appears in several places and isn't a composition of existing collectors, for example a top-N per group with a bounded priority queue. Make the combiner correct even if you don't plan parallel use, keep the accumulator free of side effects, and test it with a parallel stream to prove the combiner works.

## Worked example

Save as `Java8Features.java`.

```java
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.stream.*;

public class Java8Features {
    interface Walker { default String move() { return "walk"; } }
    interface Swimmer { default String move() { return "swim"; } }
    interface Logger { static String tag() { return "LOG"; } }

    // Two defaults with the same signature: the class must override, or it doesn't compile.
    static class Duck implements Walker, Swimmer, Logger {
        @Override public String move() { return Walker.super.move() + "+" + Swimmer.super.move(); }
    }

    record Address(String city) {}
    record Customer(String name, Address address) {}

    static Optional<Customer> find(String name) {
        return name.equals("asha")
                ? Optional.of(new Customer("asha", new Address("Pune")))
                : Optional.of(new Customer(name, null));
    }

    public static void main(String[] args) {
        System.out.println(new Duck().move() + " " + Logger.tag());   // Duck.tag() would not compile

        for (String name : List.of("asha", "ravi")) {
            String city = find(name)
                    .map(Customer::address)          // null result becomes an empty Optional
                    .map(Address::city)
                    .orElse("unknown");
            System.out.println(name + " -> " + city);
        }

        List<Integer> amounts = List.of(120, 80, 40, 200, 20);
        Map<Boolean, List<Integer>> bigOrSmall = amounts.stream()
                .collect(Collectors.partitioningBy(a -> a >= 100));
        System.out.println(bigOrSmall);
        String joined = amounts.stream().sorted()
                .map(String::valueOf)
                .collect(Collectors.joining(", ", "[", "]"));
        System.out.println(joined);
        IntSummaryStatistics stats = amounts.stream().mapToInt(Integer::intValue).summaryStatistics();
        System.out.println(stats.getMin() + " " + stats.getMax() + " " + stats.getAverage());

        // The UK clocks went forward at 01:00 on 29 March 2026: that day had 23 hours.
        ZoneId london = ZoneId.of("Europe/London");
        ZonedDateTime start = ZonedDateTime.of(2026, 3, 28, 12, 0, 0, 0, london);
        System.out.println(start.plus(Period.ofDays(1)).toLocalTime() + " "
                + start.plus(Duration.ofDays(1)).toLocalTime());
        System.out.println(Duration.between(start, start.plusDays(1)));

        LocalDate due = LocalDate.of(2026, 1, 31).plusMonths(1);       // clamps to the month's last day
        System.out.println(due + " " + due.format(DateTimeFormatter.ofPattern("dd MMM uuuu", Locale.UK)));
        System.out.println(Period.between(LocalDate.of(2024, 2, 29), LocalDate.of(2026, 12, 3)));
    }
}
```

Run `java Java8Features.java`. Expected output:

```text
walk+swim LOG
asha -> Pune
ravi -> unknown
{false=[80, 40, 20], true=[120, 200]}
[20, 40, 80, 120, 200]
20 200 92.0
12:00 13:00
PT23H
2026-02-28 28 Feb 2026
P2Y9M4D
```

The records are Java 16 syntax, used to keep the example short; everything else is Java 8 API. `start.plusDays(1)` is calendar arithmetic, so the `Duration` between the two moments is only 23 hours.

## Practise it

**Practice:** Write `Optional<String> managerEmail(String employeeId)` over three lookups that each return `Optional` (employee, then manager, then email), with no `isPresent` or `get` calls. Then write a method that schedules a daily 09:00 reminder in `America/New_York` for the five days from 30 October 2026, across the daylight-saving change on 1 November, and print the `Instant` of each.

## References
- [`Optional` (Java SE 21)](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Optional.html)
- [`java.time` package summary](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/time/package-summary.html)
- [`Collector` interface](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/stream/Collector.html)
- [Java Language Specification, 9.4.1: inheritance and overriding in interfaces](https://docs.oracle.com/javase/specs/jls/se21/html/jls-9.html#jls-9.4.1)
