**Baseline:** Java 21, no preview features. **Prerequisites:** classes, interfaces and records; collections.

## What you will learn
You will use the language features added between Java 14 and 21 that change how everyday code reads:
- switch expressions;
- pattern matching for `instanceof` and `switch`;
- record patterns;
- text blocks;
- sequenced collections.

You will also learn when each one makes code clearer, and when it doesn't.

## Switch expressions (Java 14)
A `switch` can now produce a value. Arrow labels (`case "APR", "JUN" ->`) never fall through, so the
`break` bugs of the old form disappear. A block that needs several statements returns its value with `yield`. A
switch expression must be **exhaustive**: every possible input must match a case, or the code doesn't compile.

## Pattern matching for `instanceof` (Java 16)
`if (value instanceof String s && !s.isBlank())` tests the type and binds the variable in one step, with no
cast. The binding `s` is only in scope where the test is known to be true.

## Pattern matching for `switch` and record patterns (Java 21)
- A `case` can test a **type**: `case Login login ->`.
- A **record pattern** takes a record apart in the label itself: `case Purchase(String user, Money m) ->`. Patterns
  nest, so `Money(long paise, String currency)` can sit inside the `Purchase` pattern. `var` works for a
  component's type.
- A **guard** adds a condition: `case Purchase(...) when paise >= 100_000 ->`. Put guarded cases before the
  general case for the same type. The compiler rejects a case that an earlier case already covers
  (**dominance**).
- A switch throws `NullPointerException` on `null` unless you write `case null`.
- Over a **sealed** interface, the compiler knows every subtype. A switch that covers them all needs no
  `default`, and adding a new subtype breaks the build wherever it isn't handled. That's the point: prefer that
  to a `default` branch that hides the gap.

This style suits **data-oriented** code: a fixed set of message, event or result types that many operations
handle. When the set of operations is fixed and the types keep growing, ordinary polymorphism (a method on
each type) is still the better fit.

## Text blocks (Java 15)
A text block (`"""` ... `"""`) is a multi-line string literal for SQL, JSON or templates.
- The compiler removes the shared indentation. The closing delimiter's position counts towards that shared
  indentation, and putting it on the last line of content means there's no trailing newline.
- `formatted(...)` fills placeholders, like `String.format`.
- **Never build SQL by inserting user input into a text block.** Use `PreparedStatement` parameters.

## Sequenced collections (Java 21)
`List`, `Deque`, `LinkedHashSet` and sorted sets now share `getFirst()`, `getLast()` and `reversed()`.
`addFirst()` and `addLast()` work on lists, deques and `LinkedHashSet`, but a `TreeSet` throws
`UnsupportedOperationException`, because its comparator decides the order. Maps have their own versions:
`LinkedHashMap` and sorted maps offer `firstEntry()`, `lastEntry()` and `reversed()`, and `LinkedHashMap` adds
`putFirst()` and `putLast()`. `reversed()` returns a view, not a copy.

## `var`
`var` infers a local variable's type from its initialiser. Use it when the type is obvious from the right-hand
side (`var orders = new ArrayList<Order>()`). Avoid it when the reader would have to guess
(`var result = service.process()`).

## Worked example
Save as `ModernFeaturesDemo.java`.

```java
import java.util.ArrayList;
import java.util.List;

public class ModernFeaturesDemo {
    sealed interface Event permits Login, Purchase, Logout {}
    record Login(String user) implements Event {}
    record Purchase(String user, Money amount) implements Event {}
    record Logout(String user) implements Event {}
    record Money(long paise, String currency) {}

    static String describe(Event event) {
        return switch (event) {
            case null -> "no event";
            case Login(String user) -> user + " logged in";
            case Purchase(String user, Money(long paise, String currency)) when paise >= 100_000 ->
                    user + " made a large purchase of " + paise / 100 + " " + currency;
            case Purchase(String user, Money m) -> user + " spent " + m.paise() / 100 + " " + m.currency();
            case Logout(var user) -> user + " logged out";
        };
    }

    static int daysIn(String month) {
        return switch (month) {
            case "FEB" -> 28;
            case "APR", "JUN", "SEP", "NOV" -> 30;
            default -> {
                if (month.length() != 3) throw new IllegalArgumentException(month);
                yield 31;
            }
        };
    }

    public static void main(String[] args) {
        List<Event> events = List.of(
                new Login("asha"),
                new Purchase("asha", new Money(250_000, "INR")),
                new Purchase("ravi", new Money(4_500, "INR")),
                new Logout("asha"));
        for (Event e : events) System.out.println(describe(e));
        System.out.println(describe(null));

        System.out.println(daysIn("APR") + " " + daysIn("JAN"));

        Object value = "  padded  ";
        if (value instanceof String s && !s.isBlank()) System.out.println("[" + s.strip() + "]");

        String json = """
                {
                  "user": "%s",
                  "events": %d
                }""".formatted("asha", events.size());
        System.out.println(json);

        var recent = new ArrayList<>(List.of("login", "purchase", "logout"));
        System.out.println(recent.getFirst() + " " + recent.getLast() + " " + recent.reversed());
    }
}
```

Compile with `javac --release 21 ModernFeaturesDemo.java`, then run `java ModernFeaturesDemo`. Expected output:

```text
asha logged in
asha made a large purchase of 2500 INR
ravi spent 45 INR
asha logged out
no event
30 31
[padded]
{
  "user": "asha",
  "events": 4
}
login logout [logout, purchase, login]
```

## Practice and self-review
- Add a `Refund(String user, Money amount)` record to `Event` and compile. Read the error, then handle it.
- Move the guarded `Purchase` case below the general one. What does the compiler say, and why?
- Delete `case null` and call `describe(null)`. What happens?
- Rewrite `describe` with an `if`/`instanceof` chain and compare the two versions. What can the compiler no longer
  check for you?
- Find a place in your own code where a `default` branch hides a case that should have been handled.

## References
- [Pattern matching for switch (JEP 441)](https://openjdk.org/jeps/441)
- [Record patterns (JEP 440)](https://openjdk.org/jeps/440)
- [Text blocks programmer's guide](https://docs.oracle.com/en/java/javase/21/text-blocks/index.html)
- [Sequenced collections (JEP 431)](https://openjdk.org/jeps/431)
