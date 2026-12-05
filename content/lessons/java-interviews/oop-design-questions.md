**Baseline:** Java 21. **Prerequisites:** classes, interfaces and records.

OOP questions check whether you can design types that are easy to use correctly. Expect "abstract class or
interface?", "why prefer composition?" and "how do you make a class immutable?".

## Abstract class or interface?

| | Interface | Abstract class |
|---|---|---|
| State | Constants only, no instance fields | Instance fields and constructors |
| Methods | Abstract, `default`, `static` and (Java 9+) `private` | Any |
| Inheritance | A class can implement many | A class can extend one |
| Use it for | A capability or contract (`Comparable`, `Runnable`) | Shared state and code for closely related classes |

Good answer: "I start with an interface because it doesn't tie implementations to one hierarchy. I add an
abstract base class only when several implementations really share state or a template method." Default methods
let an interface grow without breaking implementations, but they can't hold state.

## Composition over inheritance

Inheritance couples a subclass to its parent's implementation details. The classic example: a `HashSet` subclass
that counts additions by overriding both `add` and `addAll` double-counts, because `HashSet.addAll` calls `add`
internally. Composition (holding a `Set` and forwarding to it) depends only on the public contract.

Use inheritance for a true "is-a" relationship that obeys the **Liskov substitution principle**: code that works
with the parent must work with any subclass. A `Square` that extends a mutable `Rectangle` breaks it, because
setting the width changes the height.

## Overriding rules

An overriding method must keep the signature. It may:
- return a subtype (a covariant return type);
- widen access (protected to public), but never narrow it;
- throw fewer or narrower checked exceptions, never broader ones.

Fields and static methods are not polymorphic: they are hidden, and chosen by the compile-time type.

## SOLID in one line each

- **Single responsibility:** a class has one reason to change.
- **Open/closed:** add behaviour by adding code (a new implementation), not by editing a growing `if` chain.
- **Liskov substitution:** subtypes must honour the parent's contract.
- **Interface segregation:** small, focused interfaces instead of one large one.
- **Dependency inversion:** depend on abstractions, and pass dependencies in (constructor injection).

Give one concrete example of each principle from your own code rather than reciting definitions.

## Immutability

A class is immutable when its state cannot change after construction. The recipe:

1. Make the class `final` (or seal it), so subclasses can't add mutable state.
2. Make all fields `private final`.
3. Provide no setters. Return a new object for every change (`withAmount(...)`).
4. **Make defensive copies** of mutable inputs and outputs, such as lists and arrays.

Immutable objects are thread-safe without locks, safe as map keys, and easy to reason about. **Records** give you
final fields, a canonical constructor, accessors, `equals`, `hashCode` and `toString`. But a record holding a
`List` is only shallowly immutable: copy the list in the constructor.

## Sealed types and pattern matching

A **sealed** interface (Java 17) lists the classes allowed to implement it. With records and pattern matching for
`switch` (Java 21), the compiler can check that a `switch` handles every case, with no `default` needed. Adding a
new shape then breaks the build in every place that must handle it, instead of failing at run time.

## Interview questions

**Q: A class implements two interfaces with the same `default` method. What happens?**
It doesn't compile: "types A and B are incompatible; class AB inherits unrelated defaults for hi() from types A and
B". The class must override the
method, and it can call either version explicitly: `A.super.hi() + B.super.hi()`. A class method, inherited or
declared, always wins over an interface default.

**Q: What goes wrong when a constructor calls an overridable method?**
The subclass override runs before the subclass's fields are initialised. With a parent constructor calling
`describe()`, the child's override printed `label=null` for a field initialised to `"set"`. A `final` field
initialised with a constant (`"child"`) looked set only because the compiler inlines constants. Call only `private`,
`final` or `static` methods from constructors.

**Q: Can a record extend a class? Where does validation go?**
No. A record implicitly extends `java.lang.Record` and is final, so an `extends` clause doesn't parse; it can
implement interfaces. Validate in a compact constructor, `Range { if (lo > hi) throw new IllegalArgumentException(...); }`,
which runs before the fields are assigned.

**Q: Inner class or static nested class?**
Prefer `static` nested. An inner class that uses its outer instance holds a hidden `this$0` reference to it, so an
inner object handed to a cache or another thread keeps the whole outer object alive. Since JDK 18, javac omits that
field when the inner class never uses the outer instance, but a static nested class makes the intent explicit and
can be created without an outer object.

**Q: Can you override a `private` method?**
No. Private methods aren't inherited, so a subclass method with the same signature is a new, unrelated method.
`@Override` on it fails with "method does not override or implement a method from a supertype", which is exactly
why the annotation is worth writing.

**Q: In `equals`, should you use `instanceof` or `getClass()`?**
`instanceof` lets subclass instances equal parent instances, but if a subclass adds a field and overrides `equals`,
symmetry breaks (`point.equals(colorPoint)` but not the reverse). `getClass()` keeps symmetry, but a subclass
instance never equals a parent instance, which surprises code expecting Liskov substitution. The clean way out is to
make value classes `final`, or records, so the question doesn't arise.

## Worked example

Save as `ShapesDemo.java`.

```java
import java.util.ArrayList;
import java.util.List;

public class ShapesDemo {
    sealed interface Shape permits Circle, Rectangle {}

    record Circle(double radius) implements Shape {
        Circle {
            if (radius <= 0) throw new IllegalArgumentException("radius must be positive");
        }
    }

    record Rectangle(double width, double height) implements Shape {}

    static double area(Shape shape) {
        return switch (shape) {             // exhaustive: no default needed
            case Circle c -> Math.PI * c.radius() * c.radius();
            case Rectangle r -> r.width() * r.height();
        };
    }

    record Order(String id, List<String> items) {
        Order {
            items = List.copyOf(items);     // defensive, unmodifiable copy
        }
    }

    public static void main(String[] args) {
        System.out.printf("%.2f%n", area(new Circle(1)));
        System.out.println(area(new Rectangle(2, 3)));

        var items = new ArrayList<>(List.of("book"));
        var order = new Order("o-1", items);
        items.add("pen");                   // the caller's list changes; the order's copy does not
        System.out.println(order.items());
        try {
            order.items().add("cup");
        } catch (UnsupportedOperationException e) {
            System.out.println("items are read-only");
        }
    }
}
```

Run `java ShapesDemo.java`. Expected output:

```text
3.14
6.0
[book]
items are read-only
```

## Practise it

**Practice:** Add a `Triangle` record to `Shape` without changing `area`, and read the compiler error. Then
explain why that error is useful, and how the same change would fail silently with an `if`/`instanceof` chain
that ends in a default branch.

## References
- [Sealed classes (JEP 409)](https://openjdk.org/jeps/409)
- [Pattern matching for switch (JEP 441)](https://openjdk.org/jeps/441)
- [Records (JEP 395)](https://openjdk.org/jeps/395)
