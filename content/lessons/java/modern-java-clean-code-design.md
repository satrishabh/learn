**Baseline:** Java 25; everything here also works on Java 21 (records JEP 395 in Java 16, sealed classes JEP 409 in
Java 17, record patterns JEP 440, pattern matching for `switch` JEP 441 and sequenced collections JEP 431, all in
Java 21). No preview features. **Prerequisites:** "Records, enums and sealed types: modelling data with pattern
matching", "Collections: choosing List, Set, Map and Deque, equality and immutability" and "Optional: return types
for no result, and where not to use it" in this topic. This lesson comes last in the topic and puts them together.

## What you will learn
- Use records, compact constructors and defensive copies to make invalid values impossible to create.
- Model a closed set of alternatives with sealed types, and handle them with exhaustive pattern-matching `switch`.
- Use `Optional`, sequenced collections and unmodifiable collections for what they are for.
- Apply the design habits interviewers look for: small cohesive units, constructor injection, composition, and
  validation at the right place.

## Records with rules
Records describe data transparently but provide only shallow immutability. The fields are final, but a mutable
component (a `List`, an array, a `StringBuilder`) can still be changed through the reference. Validate in a
compact constructor and make defensive copies of mutable components: `List.copyOf` copies into an unmodifiable list
and rejects `null` elements. It does not deep-copy the elements themselves.

A rule that lives in the constructor holds for every instance, so code that receives a `Money` never checks for a
negative amount again. Small value types (`Money`, `Email`, `Isbn`) replace primitives and strings that could hold
anything.

## Sealed types and pattern matching
Sealed types model a controlled set of alternatives: `sealed interface Payment permits Card, Upi, Wallet`. Because
the compiler knows every implementation, a `switch` over a `Payment` with a case for each needs no `default`, and
adding a fourth payment type turns every such `switch` into a compile error until it is handled. That is the point:
the compiler finds the places to change. A `default` branch would hide them.

Java 21 made two more features final. *Record patterns* take a record apart in the case label:
`case Card(var last4, Money(long paise))`. *Guards* refine a case: `when paise > 200_000`. Cases are checked top to
bottom, so put the guarded case before the general one. A pattern `switch` throws `NullPointerException` for a
`null` input unless there is a `case null`. Unused pattern variables can be written as `_` from Java 22 (JEP 456;
a preview in 21, JEP 443).

## Collections and Optional
- `List.of`, `Set.of`, `Map.of` and `copyOf` give unmodifiable collections: changes throw
  `UnsupportedOperationException`. Return them from methods so callers cannot change your state.
- Java 21's `SequencedCollection` adds `getFirst()`, `getLast()` and `reversed()` to lists, deques, sorted sets and
  `LinkedHashSet`, replacing `list.get(list.size() - 1)`.
- Use `Optional` for a meaningful optional result: a lookup that may find nothing. Do not use it for fields or
  parameters, and never return `null` from a method declared to return `Optional`. Distinguish absence from
  dependency failure: "no such member" is an empty `Optional`; "the member database is down" is an exception.

## Design habits
Prefer small cohesive methods, constructor-injected collaborators, and names that express domain intent.
Constructor injection makes dependencies visible and the object complete once built, and tests can pass fakes
without a framework. Keep validation at boundaries (is this request well-formed?) and enforce domain invariants
where state changes (may this member borrow another book?). Compose behaviors before building inheritance
hierarchies: a `Notifier` passed in is easier to change than a `NotifyingLibraryService` subclass. Add an interface
when there is a second implementation or a boundary to test, not for every class.

## Worked example
Save as `ModernJavaDemo.java` and run it with `java ModernJavaDemo.java` (a JDK: the last step runs `javac`
through `ToolProvider`):

```java
import java.io.PrintWriter;
import java.io.StringWriter;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.spi.ToolProvider;

public class ModernJavaDemo {
    // A value with a rule: the compact constructor enforces it for every instance.
    record Money(long paise) {
        Money {
            if (paise < 0) throw new IllegalArgumentException("amount cannot be negative: " + paise);
        }
    }

    // A closed set of alternatives: the compiler knows every implementation.
    sealed interface Payment permits Card, Upi, Wallet {}
    record Card(String last4, Money amount) implements Payment {
        Card {
            if (!last4.matches("\\d{4}")) throw new IllegalArgumentException("last4 must be four digits");
        }
    }
    record Upi(String vpa, Money amount) implements Payment {}
    record Wallet(String provider, Money amount) implements Payment {}

    // Record patterns take the parts apart; a guard refines a case; no default is needed.
    static String fee(Payment payment) {
        return switch (payment) {
            case Card(var last4, Money(long paise)) when paise > 200_000 -> "card *" + last4 + ": 2% = " + paise * 2 / 100 + " paise";
            case Card(var last4, var amount) -> "card *" + last4 + ": flat 500 paise";
            case Upi(var vpa, var amount) -> "upi " + vpa + ": no fee";
            case Wallet(var provider, Money(long paise)) -> provider + ": 1% = " + paise / 100 + " paise";
        };
    }

    // A defensive copy: the record keeps its own unmodifiable list.
    record Basket(List<String> items) {
        Basket {
            items = List.copyOf(items);
        }
    }

    static final Map<String, String> MEMBERS = Map.of("m1", "Asha");

    static Optional<String> findMember(String id) {
        return Optional.ofNullable(MEMBERS.get(id));    // absence is a normal answer here
    }

    public static void main(String[] args) throws Exception {
        for (Payment p : List.of(new Card("4242", new Money(500_000)), new Card("1111", new Money(10_000)),
                new Upi("asha@upi", new Money(10_000)), new Wallet("paytm", new Money(10_000)))) {
            System.out.println(fee(p));
        }
        try {
            new Money(-1);
        } catch (IllegalArgumentException e) {
            System.out.println("rejected: " + e.getMessage());
        }

        List<String> source = new ArrayList<>(List.of("Effective Java", "Kafka in Action"));
        Basket basket = new Basket(source);
        source.add("changed outside");
        System.out.println("basket after the caller's list changed: " + basket.items());
        System.out.println("first and last (Java 21 SequencedCollection): " + basket.items().getFirst()
                + " / " + basket.items().getLast());
        try {
            basket.items().add("sneaked in");
        } catch (UnsupportedOperationException e) {
            System.out.println("basket.items().add: UnsupportedOperationException");
        }

        System.out.println("m1: " + findMember("m1").map(String::toUpperCase).orElse("unknown"));
        System.out.println("m9: " + findMember("m9").map(String::toUpperCase).orElse("unknown"));

        // Remove one case and the switch no longer compiles: exhaustiveness is checked by javac.
        Path dir = Files.createTempDirectory("sealed");
        Files.writeString(dir.resolve("Fees.java"), """
                class Fees {
                    sealed interface Payment permits Card, Upi {}
                    record Card(String last4) implements Payment {}
                    record Upi(String vpa) implements Payment {}
                    static String fee(Payment p) {
                        return switch (p) {
                            case Card c -> "card";
                        };
                    }
                }
                """);
        StringWriter out = new StringWriter();
        int status = ToolProvider.findFirst("javac").orElseThrow()
                .run(new PrintWriter(out), new PrintWriter(out), "-d", dir.toString(), dir.resolve("Fees.java").toString());
        String error = out.toString().lines().filter(l -> l.contains("error:")).findFirst().orElse("(none)");
        System.out.println("javac exit " + status + ": " + error.substring(error.indexOf("error:")));
    }
}
```

Expected output:

```text
card *4242: 2% = 10000 paise
card *1111: flat 500 paise
upi asha@upi: no fee
paytm: 1% = 100 paise
rejected: amount cannot be negative: -1
basket after the caller's list changed: [Effective Java, Kafka in Action]
first and last (Java 21 SequencedCollection): Effective Java / Kafka in Action
basket.items().add: UnsupportedOperationException
m1: ASHA
m9: unknown
javac exit 1: error: the switch expression does not cover all possible input values
```

The guarded `Card` case matches only the large payment; the second `Card` case takes the rest. `new Money(-1)`
never exists. The basket kept its own copy when the caller's list changed, and refuses changes itself. The lookup
for `m9` is an ordinary empty result, not an error. The last line is the compiler refusing a `switch` that
forgets `Upi`: with sealed types, a missing case is a build failure, not a production bug.

## Practice and self-review
- Add a `NetBanking` payment type to `permits`. List every place the compiler now asks you to change.
- Move the guarded `Card` case below the unguarded one. What does `javac` say, and why?
- Give `Basket` a `List<StringBuilder>` instead and show that `List.copyOf` does not protect the elements.
- Refactor a controller containing validation, SQL, and response formatting into boundary, service, and repository
  collaborators. Preserve its behavior with tests for valid input, invalid input, absence, and dependency failure.
- Explain which change becomes easier after that refactoring, and where you chose not to add an interface.

## References
- [Java 25 language guide](https://docs.oracle.com/en/java/javase/25/language/index.html)
- [Records (JEP 395)](https://openjdk.org/jeps/395)
- [Sealed classes (JEP 409)](https://openjdk.org/jeps/409)
- [Pattern matching for switch (JEP 441)](https://openjdk.org/jeps/441)
- [Record patterns (JEP 440)](https://openjdk.org/jeps/440)
- [Sequenced collections (JEP 431)](https://openjdk.org/jeps/431)
- [Unnamed variables and patterns (JEP 456)](https://openjdk.org/jeps/456)
