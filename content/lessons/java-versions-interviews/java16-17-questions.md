**Baseline:** Java 16 (March 2021) and Java 17 LTS (14 September 2021); the example runs on Java 21. **Prerequisites:** the previous lesson. The Java topic's lesson "Records, enums and sealed types: modelling data with pattern matching" covers modelling with records and sealed interfaces.

"Java 17 interview questions" are really about the features that were final by the first LTS after 11: records, pattern matching for `instanceof`, sealed classes, and the strong encapsulation that broke some upgrades. Spring Boot 3.0 made Java 17 its minimum, which is why so many teams moved to it.

## What changed between 11 and 17

| Release | Feature | JEP |
|---|---|---|
| 16 | Records | 395 |
| 16 | Pattern matching for `instanceof` | 394 |
| 16 | JDK internals strongly encapsulated by default | 396 |
| 16 | Warnings for value-based classes (`new Integer(5)` deprecated for removal; Java 25 keeps it deprecated but no longer for removal) | 390 |
| 16 | `jpackage`, Unix-domain socket channels, elastic metaspace | 392, 380, 387 |
| 17 | Sealed classes | 409 |
| 17 | JDK internals strongly encapsulated, `--illegal-access` gone | 403 |
| 17 | Enhanced pseudo-random number generators | 356 |
| 17 | Always-strict floating point (`strictfp` is now redundant) | 306 |
| 17 | Context-specific deserialisation filters | 415 |
| 17 | Security Manager and Applet API deprecated for removal | 411, 398 |
| 17 | RMI Activation removed; experimental AOT and Graal JIT removed | 407, 410 |

Previews in 17 that interviewers may probe: pattern matching for `switch` (JEP 406, final in 21) and the Foreign Function and Memory API (JEP 412, an incubator; final in 22). Small APIs: `Stream.toList` and `mapMulti` (16), `HexFormat` (17).

## Records in one paragraph

A record is a transparent carrier for a fixed set of values. `record Point(int x, int y) {}` gets `private final` fields, a canonical constructor, accessors named `x()` and `y()` (not `getX()`), and `equals`, `hashCode` and `toString` based on all components. A record class is implicitly `final`, extends `java.lang.Record`, and can't declare instance fields beyond its components. It can implement interfaces and have static members and extra methods. A **compact constructor** (`Point { ... }`) validates or normalises the parameters, and the fields are assigned after it runs. Records are **shallowly** immutable: a `List` component can still be mutated unless you copy it with `List.copyOf`.

## Sealed classes in one paragraph

`sealed interface Payment permits Card, Upi, Cash` fixes the set of direct subtypes. Each permitted subtype must be `final`, `sealed` or `non-sealed` (records are implicitly final), and must live in the same module, or the same package if there's no named module. If they're in the same source file, the `permits` clause can be left out. Sealing is a statement about the **domain**: these are all the kinds of payment. In Java 21 it lets a `switch` be checked for exhaustiveness with no `default`.

## Strong encapsulation

From 9 to 15, class-path code could reflect into JDK internals with a one-time warning. Java 16 denied that by default, and Java 17 made `--illegal-access` obsolete (JEP 403). Now `setAccessible(true)` on a private member of a `java.*` class throws `InaccessibleObjectException`, unless the package is opened with `--add-opens java.base/java.util=ALL-UNNAMED`. `sun.misc.Unsafe` is still available through the `jdk.unsupported` module. Old versions of libraries that did deep reflection, such as bytecode tools and serialisers, were the usual casualties: the fix is upgrading the library, not adding `--add-opens` everywhere.

## Starter questions

**Q: What is a record?**
A class whose state is exactly the components in its header, final and shallowly immutable, with generated accessors, `equals`, `hashCode` and `toString`. Use it for values: DTOs, keys, events, results.

**Q: What does pattern matching for `instanceof` change?**
`if (obj instanceof String s)` tests and binds in one step, so the cast disappears. The variable `s` is in scope only where the test is known to be true, so `if (!(obj instanceof String s)) return;` makes `s` usable after the `if`. It became final in Java 16 (JEP 394).

**Q: What is a sealed class?**
A class or interface that lists which classes may extend or implement it. It gives you the closed hierarchy of an `enum`, but each subtype can carry different data.

**Q: Why is Java 17 such a common baseline?**
It was the first LTS with records and sealed classes, and Spring Boot 3.0 requires at least Java 17. Libraries that want to use records in their APIs moved their baseline there too.

## Beginner questions

**Q: Can a record have extra fields or setters?**
No instance fields beyond its components, and no setters, because the fields are final. It can have static fields, static and instance methods, and additional constructors that call the canonical one. A "wither" such as `withX(int x)` returns a new record.

**Q: Where does validation go in a record?**
In a compact constructor: `Card { if (last4.length() != 4) throw new IllegalArgumentException(...); }`. It runs before the fields are assigned, and it can also normalise parameters, for example `tags = List.copyOf(tags);`.

**Q: What are the three modifiers a permitted subclass can have?**
`final` (no further subclasses), `sealed` (its own closed list) or `non-sealed` (open again to any subclass). The compiler forces you to choose, so the decision is explicit.

**Q: What does `Stream.toList()` return?**
An unmodifiable list, which allows `null` elements. It's shorter than `collect(Collectors.toList())`, which makes no promise about mutability. Changing one for the other in code that later adds to the list breaks at run time.

## Intermediate questions

**Q: Can a record be a JPA entity?**
No. The Jakarta Persistence specification requires an entity class that isn't `final` and has a no-argument constructor, and providers rely on mutable state and subclass proxies for lazy loading. Records work well as query projections and DTOs at the edges of the persistence layer.

**Q: Records are immutable. Is this one: `record Team(String name, List<String> members) {}`?**
Only shallowly. `team.members().add("x")` mutates the list the caller passed in, and changes `hashCode`, which breaks the record as a map key. Copy in the compact constructor with `members = List.copyOf(members);`.

**Q: When is a sealed interface better than an enum?**
When each case needs different data: `Card(last4, pence)`, `Upi(handle, pence)`, `Cash(pence)`. An enum constant has one fixed set of fields. Sealed types plus records give you algebraic data types, which Java 21's pattern matching for `switch` can take apart safely.

**Q: After moving to 17, a library fails with `InaccessibleObjectException`. What do you do?**
Read the message: it names the module and package, such as `module java.base does not "opens java.util" to unnamed module`. First upgrade the library, because most fixed their deep reflection years ago. If you can't, add the narrowest `--add-opens` for that package, document why, and track removing it. Don't open every package of `java.base`.

## Final-round questions

**Q: Design a payment model where adding a new payment type forces every handler to be updated.**
A sealed interface `Payment` with a record per kind, and handlers written as switch expressions over `Payment` with no `default`. On Java 21, adding `Wallet` to the `permits` list makes every such `switch` fail to compile until it handles `Wallet`. On 17, with only `instanceof` patterns, you get no such check, which is a reason to move to 21.

**Q: Why did the JDK team strongly encapsulate internals, and what did it cost?**
Internals change between releases, so code that reached into them broke on upgrades, and it blocked the JDK from changing its own implementation safely. It also improves security, because code can't reach privileged internals. The cost was a migration wave: frameworks had to move to supported APIs such as `MethodHandles.Lookup`, and teams carried `--add-opens` flags for a while.

**Q: Deprecated for removal in 17: what would you check in an old codebase?**
The Security Manager (JEP 411): any `System.setSecurityManager` or policy files, often in plugin systems or old test harnesses. From Java 24 it is permanently disabled (JEP 486), and `setSecurityManager` throws `UnsupportedOperationException`. Applets (JEP 398): only legacy desktop code. `new Integer(...)` and similar boxing constructors (JEP 390): replace with `valueOf`. Run `jdeprscan --for-removal` over the JARs to list them, using the JDK you're moving to: Java 25 dropped "for removal" from the boxing constructors (JDK-8354335), so its `jdeprscan --for-removal` no longer reports them, though they're still deprecated.

## Worked example

Save as `Java17Features.java`.

```java
import java.lang.reflect.InaccessibleObjectException;
import java.util.*;
import java.util.random.RandomGenerator;
import java.util.random.RandomGeneratorFactory;
import java.util.stream.*;

public class Java17Features {
    // Java 16: records. Java 17: sealed types.
    sealed interface Payment permits Card, Upi, Cash {}
    record Card(String last4, long pence) implements Payment {
        Card {                                           // compact constructor: validate, then fields are set
            if (last4.length() != 4) throw new IllegalArgumentException("last4 must have 4 digits");
        }
    }
    record Upi(String handle, long pence) implements Payment {}
    record Cash(long pence) implements Payment {}

    static String describe(Payment p) {
        if (p instanceof Card c && c.pence() > 10_000) return "large card payment ending " + c.last4();
        if (p instanceof Card c) return "card ending " + c.last4();     // Java 16: pattern matching
        if (p instanceof Upi u) return "UPI " + u.handle();
        return "cash";
    }

    public static void main(String[] args) {
        List<Payment> payments = List.of(new Card("4242", 25_000), new Upi("asha@bank", 900), new Cash(500));
        payments.stream().map(Java17Features::describe).forEach(System.out::println);
        System.out.println(new Cash(500).equals(new Cash(500)) + " " + new Upi("a@b", 1));
        try {
            new Card("42", 1);
        } catch (IllegalArgumentException e) {
            System.out.println(e.getMessage());
        }

        System.out.println(Payment.class.isSealed() + " " + Arrays.stream(Payment.class.getPermittedSubclasses())
                .map(Class::getSimpleName).toList());

        List<Integer> evens = IntStream.rangeClosed(1, 6).filter(n -> n % 2 == 0).boxed().toList(); // Java 16
        try {
            evens.add(8);
        } catch (UnsupportedOperationException e) {
            System.out.println(evens + " is unmodifiable");
        }

        // Java 16/17: JDK internals are strongly encapsulated, so deep reflection into java.* fails.
        try {
            var field = ArrayList.class.getDeclaredField("elementData");
            field.setAccessible(true);
            System.out.println("opened");
        } catch (InaccessibleObjectException | NoSuchFieldException e) {
            System.out.println(e.getClass().getSimpleName());
        }

        RandomGenerator rng = RandomGeneratorFactory.of("L64X128MixRandom").create(42L);  // Java 17
        System.out.println(rng.getClass().getSimpleName() + " " + rng.ints(3, 0, 100).boxed().toList());
        System.out.println(HexFormat.ofDelimiter(":").formatHex(new byte[] {10, 127, -1}));    // Java 17
    }
}
```

Run `java Java17Features.java`. Expected output:

```text
large card payment ending 4242
UPI asha@bank
cash
true Upi[handle=a@b, pence=1]
last4 must have 4 digits
true [Card, Upi, Cash]
[2, 4, 6] is unmodifiable
InaccessibleObjectException
L64X128MixRandom [98, 1, 80]
0a:7f:ff
```

The order of `if` checks in `describe` matters: the guarded `Card` test must come before the plain one. Java 21's pattern `switch` turns that ordering mistake into a compile error. A seeded `L64X128MixRandom` gives the same numbers on every run, which is what you want in tests.

## Practise it

**Practice:** Model shipping options as a sealed interface with three records (`Standard`, `Express(int hours)`, `Collect(String store)`), each validated in a compact constructor. Write `price(Shipping s)` on Java 17 with `instanceof` patterns, then on Java 21 with a switch expression, and add a fourth option to see which version catches the missing case.

## References
- [JEP 395: Records](https://openjdk.org/jeps/395)
- [JEP 409: Sealed Classes](https://openjdk.org/jeps/409)
- [JEP 403: Strongly Encapsulate JDK Internals](https://openjdk.org/jeps/403)
- [JEP 356: Enhanced Pseudo-Random Number Generators](https://openjdk.org/jeps/356)
