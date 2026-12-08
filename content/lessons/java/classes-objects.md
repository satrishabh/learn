**Baseline:** Java 25. Everything here works on Java 21 except the code before `super(...)`, which needs Java 25.
**Prerequisites:** "Strings and text: immutability, StringBuilder, text blocks, formatting and Unicode".

## What you will learn

- What a class and an object are, and how fields, constructors and methods fit together.
- `this`, constructor chaining with `this(...)`, and the default constructor.
- `static` fields and methods, which belong to the class and not to any one object.
- Encapsulation: private fields, validation in the constructor, and not handing out your internal lists.
- Packages and the four access levels (`public`, `protected`, package access, `private`), with the compiler errors
  you get when you break them.
- The order Java runs initialisers in, and flexible constructor bodies, final in Java 25 (JEP 513): code before
  `super(...)`.

Where this shows up: every service, entity and DTO is a class. A class whose fields anyone can set leads to
"how did this learner get negative XP?" bugs. Interviews ask about `static` versus instance, access modifiers,
constructor chaining, and why calling an overridable method from a constructor is risky.

## Classes, objects, fields and constructors

A **class** describes a kind of thing: the data each one holds (**fields**) and what it can do (**methods**). An
**object** is one instance, created with `new`. `new Learner("Asha")` creates a learner with its own `name`, `xp`
and `badges`.

A **constructor** has the class's name and no return type. It runs once per `new`, and its job is to leave the
object in a valid state. The worked example's constructor rejects a blank name and negative XP, so no code anywhere
can hold a `Learner` in a broken state.

- **`this.name = name`**: inside a constructor or method, `this` is the current object. Write `this.` when a
  parameter has the same name as a field.
- **`this(name, 0)`**: one constructor calls another in the same class. Keep the checks in one main constructor and
  have the others delegate to it.
- **Default constructor**: if a class declares no constructor, Java adds one with no parameters. It gets the
  class's access modifier, or package access if the class has none (JLS 8.8.9). As soon as you write any
  constructor, the default one is gone.
- **Default values**: a field that is not assigned starts at `0`, `false` or `null`. A `final` field must be
  assigned exactly once by the time each constructor finishes.

## `static`: one per class

A `static` field has exactly one copy, however many objects exist (JLS 8.3.1.1). `Learner.created` counts learners
across all instances. A `static` method has no `this`, so it can only use static fields directly. Call it through
the class name: `Learner.created()`.

Use `static` for constants (`static final`), factory methods and stateless helpers. Avoid mutable `static` fields in
services: they are shared by every request and every thread.

## Encapsulation

Make fields `private` and change them only through methods that keep the rules. `earn(points)` rejects
non-positive points and awards the badge in one place. If `xp` were public, any caller could set it to -5.

The leak people miss is a getter that returns an internal mutable collection. `LeakyLearner.badges()` returns its
own `ArrayList`, so a caller can add a fake badge to it. `Learner.badges()` returns `List.copyOf(badges)`. That is
an unmodifiable copy (`List.copyOf`, since Java 10), so adding to it throws `UnsupportedOperationException`, and
the learner's list stays unchanged (line 3).

## Packages and access levels

A **package** groups related classes and gives them a namespace: `com.learn.model.Progress`. The source file starts
with `package com.learn.model;`, and by convention the directory path matches.

| Modifier | Who can use the member (JLS 6.6.1) |
|---|---|
| `public` | Any code |
| `protected` | The same package, and subclasses in other packages, with some limits |
| none (package access) | Only code in the same package |
| `private` | Only code inside the same top-level class |

Start with `private` and open up only what callers need. The compiler enforces these rules. Here is a `Report` in
`com.learn.app` reading a package-access field of `com.learn.model.Progress` (javac 25, run on Windows):

```text
com\learn\app\Report.java:7: error: percent is not public in Progress; cannot be accessed from outside package
        return p.percent;
                ^
1 error
```

And code in another class writing a `private` field:

```text
Private.java:7: error: xp has private access in Account
        a.xp = 500;
         ^
1 error
```

## The order objects are built in

When a class is first used, Java runs its static initialisers once, in source order (JLS 12.4). For each `new`, after any
prologue (see the next section), the superclass part is built first. Then the class's own field initialisers and instance initialiser blocks run, in the
order they appear in the source, and then the rest of the constructor body (JLS 12.5). Line 4 of the worked example
prints the trace for two `new Trace()` calls: the static initialiser appears once, and the instance steps twice.

**The trap.** A superclass constructor runs **before** the subclass's fields are set. If it calls a method that the
subclass overrides, that method sees the subclass's fields at their default values. In the worked example,
`OldStylePaidCourse` describes itself as costing `0 paise`, because `Course`'s constructor called `describe()`
before `pricePaise` was assigned.

## Flexible constructor bodies (Java 25, JEP 513)

Before Java 25, unless preview features were enabled, `super(...)` or `this(...)` had to be the first statement
in a constructor. Since Java 25, a
constructor can run statements **before** it. Those statements are called the **prologue**. This was previewed in
Java 22 (JEP 447), 23 (JEP 482) and 24 (JEP 492), and is final in Java 25 (JEP 513).

The prologue is an early construction context. It may:

- check arguments, and compute values to pass to `super(...)`;
- **assign** the class's own fields.

It may not otherwise use the object being built. It cannot read its fields or call its methods, explicitly or
implicitly through `this`.

```mermaid
flowchart LR
    accTitle: How new PaidCourse runs with a flexible constructor body
    accDescr: The prologue checks the price and assigns pricePaise. Then super(title) runs the Course constructor, which sets the title and calls describe. Because pricePaise is already set, the overriding describe sees the real price. Then the epilogue, the statements after super, runs.
    A["prologue: check price, assign pricePaise"] --> B["super(title): Course sets title"]
    B --> C["Course calls describe(): sees the price"]
    C --> D["epilogue: statements after super(...)"]
```

`PaidCourse` checks the price and assigns `pricePaise` before `super(title)`, so `Course` sees the real price
(line 5). Reading the object in the prologue is still an error:

```text
Early.java:8: error: cannot reference describe() before supertype constructor has been called
        String label = describe();
                       ^
1 error
```

On Java 21, the worked example does not compile, because `PaidCourse` has statements before `super(title)`. javac 21
reports:

```text
ClassesDemo.java:77: error: call to super must be first statement in constructor
        super(title);
             ^
1 error
```

On Java 21 or older, validate in a static helper method called inside the `super(...)` argument list. Best of all,
don't call overridable methods from constructors.

## Common mistakes

- Public mutable fields, or a setter for every field. Expose behaviour (`earn`), not raw state.
- Returning the internal list or array from a getter.
- Duplicating validation in each constructor instead of chaining to one with `this(...)`.
- A mutable `static` field used as a per-user cache or counter in a web service.
- Calling an overridable method from a constructor.
- Writing a constructor with parameters and expecting `new Thing()` to still compile.

## Worked example

`ClassesDemo.java` builds learners, shows a leaking getter, traces the initialisation order, and compares the Java 25
constructor with the older style. Run it on JDK 25.

```java
import java.util.ArrayList;
import java.util.List;

// A learner: private state, checked in the constructor and changed only through methods.
class Learner {
    private static int created = 0;                    // one copy for the whole class
    private final String name;                         // set once, in the constructor
    private int xp;                                    // starts at 0, the default for int
    private final List<String> badges = new ArrayList<>();

    Learner(String name, int xp) {
        if (name == null || name.isBlank()) throw new IllegalArgumentException("name is required");
        if (xp < 0) throw new IllegalArgumentException("xp must not be negative");
        this.name = name.strip();                      // this.name is the field, name the parameter
        this.xp = xp;
        created++;
    }

    Learner(String name) {
        this(name, 0);                                 // chain to the main constructor
    }

    static int created() { return created; }
    String name() { return name; }
    int xp() { return xp; }

    void earn(int points) {
        if (points <= 0) throw new IllegalArgumentException("points must be positive");
        xp += points;
        if (xp >= 100 && !badges.contains("century")) badges.add("century");
    }

    List<String> badges() { return List.copyOf(badges); }   // a read-only copy: callers cannot change ours

    @Override
    public String toString() { return name + " (" + xp + " xp, badges " + badges + ")"; }
}

// The same idea without encapsulation: the getter hands out the real list.
class LeakyLearner {
    private final List<String> badges = new ArrayList<>();
    List<String> badges() { return badges; }
}

// The order Java runs initialisers in.
class Trace {
    static final List<String> LOG = new ArrayList<>();
    static { LOG.add("static initializer"); }
    private final String first = log("field first");
    { log("instance initializer"); }
    private final String second = log("field second");

    Trace() { log("constructor body"); }

    static String log(String step) { LOG.add(step); return step; }
}

// A superclass constructor that calls an overridable method: a known trap.
class Course {
    private final String title;
    final String describedAs;

    Course(String title) {
        this.title = title;
        this.describedAs = describe();                 // runs the subclass version, if there is one
    }

    String describe() { return title; }
}

class PaidCourse extends Course {
    private final long pricePaise;

    PaidCourse(String title, long pricePaise) {
        if (pricePaise <= 0) throw new IllegalArgumentException("price must be positive");
        this.pricePaise = pricePaise;                  // before super(...): allowed since Java 25 (JEP 513)
        super(title);
    }

    @Override
    String describe() { return super.describe() + " at " + pricePaise + " paise"; }
}

class OldStylePaidCourse extends Course {
    private final long pricePaise;

    OldStylePaidCourse(String title, long pricePaise) {
        super(title);                                  // Course calls describe() before the next line runs
        this.pricePaise = pricePaise;
    }

    @Override
    String describe() { return super.describe() + " at " + pricePaise + " paise"; }
}

public class ClassesDemo {
    public static void main(String[] args) {
        Learner asha = new Learner("  Asha ");
        Learner ravi = new Learner("Ravi", 90);
        asha.earn(40);
        ravi.earn(15);
        System.out.println("1 " + asha + "; " + ravi + "; learners created: " + Learner.created());

        String rejected;
        try {
            new Learner(" ", 10);
            rejected = "accepted";
        } catch (IllegalArgumentException e) {
            rejected = e.getMessage();
        }
        System.out.println("2 blank name: " + rejected + "; learners created: " + Learner.created());

        String copyResult;
        try {
            ravi.badges().add("fake");
            copyResult = "changed";
        } catch (UnsupportedOperationException e) {
            copyResult = "UnsupportedOperationException";
        }
        LeakyLearner leaky = new LeakyLearner();
        leaky.badges().add("fake");
        System.out.println("3 adding to a copied list: " + copyResult + ", ravi still " + ravi.badges()
                + "; adding to a leaked list: " + leaky.badges());

        new Trace();
        new Trace();
        System.out.println("4 " + String.join(" -> ", Trace.LOG));

        System.out.println("5 PaidCourse described as: " + new PaidCourse("Spring Boot", 49_900).describedAs
                + "; old style: " + new OldStylePaidCourse("Spring Boot", 49_900).describedAs);
    }
}
```

Output on JDK 25:

```text
1 Asha (40 xp, badges []); Ravi (105 xp, badges [century]); learners created: 2
2 blank name: name is required; learners created: 2
3 adding to a copied list: UnsupportedOperationException, ravi still [century]; adding to a leaked list: [fake]
4 static initializer -> field first -> instance initializer -> field second -> constructor body -> field first -> instance initializer -> field second -> constructor body
5 PaidCourse described as: Spring Boot at 49900 paise; old style: Spring Boot at 0 paise
```

What to notice:

- **Line 1:** the name was stripped by the constructor, and Ravi passed 100 XP and got the badge once.
- **Line 2:** the rejected learner was never counted, because the exception stopped the constructor before
  `created++`.
- **Line 3:** the copied list refuses changes; the leaked list accepted a fake badge.
- **Line 5:** the same `describe()` gives the price with a flexible constructor body, and `0 paise` in the old style.

## Practice and self-review

1. Add a constructor `Learner(String name, int xp, List<String> badges)` that chains correctly and copies the list.
2. Make `created` count only learners who earned at least one badge. Where does the code go?
3. Move `Progress` and `Report` into the same package. What changes, and is that a good fix?
4. The Practice room exercise for this lesson asks you to design a `CourseProgress` class that cannot be put into an
   invalid state.

Self-review: can you explain, with line 5, why calling an overridable method from a constructor is risky?

## References

- [Java Language Changes by release (JDK 25 docs): flexible constructor bodies final in 25 (JEP 513; previews JEP 447, 482, 492)](https://docs.oracle.com/en/java/javase/25/language/java-language-changes-release.html)
- [Flexible Constructor Bodies (JDK 25 language guide)](https://docs.oracle.com/en/java/javase/25/language/flexible-constructor-bodies.html)
- [JLS 25, chapter 8: 8.3.1.1 static fields, 8.8.7 constructor body and early construction context, 8.8.9 default constructor](https://docs.oracle.com/javase/specs/jls/se25/html/jls-8.html)
- [JLS 25, 6.6: Access Control](https://docs.oracle.com/javase/specs/jls/se25/html/jls-6.html#jls-6.6)
- [JLS 25, chapter 12: 12.4 class initialisation, 12.5 creation of new class instances](https://docs.oracle.com/javase/specs/jls/se25/html/jls-12.html)
- [List (JDK 25 API): unmodifiable lists, copyOf](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/List.html)
