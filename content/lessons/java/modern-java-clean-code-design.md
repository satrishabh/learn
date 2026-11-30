**Baseline:** Java 21, no preview features unless explicitly stated. **Prerequisites:** Java basics, collections, exceptions, and basic OOP.

## What you will learn
Use Java 21 language features to express invariants and make code easier to change.

Records describe data transparently but provide only shallow immutability. Validate in a compact constructor and make defensive copies of mutable components. Sealed types model a controlled set of alternatives; an exhaustive pattern switch makes the handling of those alternatives visible.

Prefer small cohesive methods, constructor-injected collaborators, and names that express domain intent. Keep validation at boundaries and enforce domain invariants where state changes. Compose behaviors before building inheritance hierarchies. Use Optional for a meaningful optional result; distinguish absence from dependency failure.

## Worked example
Save as ModernJavaDemo.java.

```java
import java.util.List;

public class ModernJavaDemo {
    record Basket(List<String> items) {
        Basket {
            items = List.copyOf(items);
        }
    }
    sealed interface Result permits Found, Missing {}
    record Found(String name) implements Result {}
    record Missing() implements Result {}

    static String describe(Result result) {
        return switch (result) {
            case Found found -> "Found: " + found.name();
            case Missing missing -> "Missing";
        };
    }
    public static void main(String[] args) {
        var basket = new Basket(List.of("Java"));
        System.out.println(basket.items().size());
        System.out.println(describe(new Found("Java")));
    }
}
```

Compile with `javac --release 21 ModernJavaDemo.java`; run `java ModernJavaDemo`. Expected output: 1, then Found: Java on separate lines. List.copyOf rejects nulls and prevents structural changes; it does not deep-copy arbitrary element objects. Here the elements are immutable strings. The switch rejects a null input unless null is handled explicitly.

## Practice and self-review
Refactor a controller containing validation, SQL, and response formatting into boundary, service, and repository collaborators. Preserve its behavior with tests for valid input, invalid input, absence, and dependency failure. Explain which change becomes easier and avoid introducing an interface for every class without a concrete need.

## References
- [Java 21 language guide](https://docs.oracle.com/en/java/javase/21/language/index.html)