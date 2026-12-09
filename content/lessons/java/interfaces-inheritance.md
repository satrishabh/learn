**Baseline:** Java 25; everything here behaves the same on Java 21. **Prerequisites:** "Classes and objects:
constructors, static, encapsulation, packages and access".

## What you will learn

- Interfaces: abstract methods, default methods and static methods (Java 8), private methods (Java 9), and
  constants.
- Abstract classes: shared state and shared steps, with the gaps left for subclasses.
- Polymorphism: one call, and the object's own class decides which code runs.
- The rules for overriding, and the compiler errors when you break them: access, `@Override`, conflicting default
  methods, and static methods that hide instead of override.
- Composition over inheritance, with a real case where extending a JDK class gives the wrong answer.

Where this shows up: Spring injects interfaces (`PaymentGateway`, `NotificationSender`) and you write the
implementations. Polymorphism is how one loop handles quizzes, labs and exams. Interviews ask "interface or abstract
class?", "what happens when two interfaces have the same default method?", "can you override a static method?" and
"why prefer composition?".

## Interfaces

An interface says **what** something can do, not how. A class that `implements` it promises to provide each
abstract method.

| Member | Notes |
|---|---|
| `int score();` | Abstract. Interface methods with no modifier are implicitly `public` (JLS 9.4). |
| `default boolean passed() { ... }` | A method with a body that implementing classes inherit and may override. Since Java 8. |
| `static Gradable better(a, b)` | Called as `Gradable.better(...)`. Implementing classes do not inherit it (JLS 8.4.8). Since Java 8. |
| `private String band(int s)` | A helper shared by the default methods, invisible outside. Since Java 9 (JEP 213). |
| `int PASS_MARK = 60;` | Every interface field is implicitly `public`, `static` and `final` (JLS 9.3). |

Default methods were added so that libraries could add methods to existing interfaces without breaking the classes
that already implement them. Oracle's Java SE 8 notes describe them as adding functionality "and ensure binary
compatibility". Keep them small, and build them on the abstract methods, as `passed()` builds on `score()`.

## Abstract classes

An abstract class is a class that is incomplete, or to be considered incomplete (JLS 8.1.1.1). It cannot be
instantiated:

```text
Abstract.java:6: error: Activity is abstract; cannot be instantiated
    Activity make() { return new Activity(); }
                             ^
1 error
```

Unlike an interface, it can have constructors, instance fields and non-public methods. In the worked example,
`Activity` holds the `title`, and `report()` is `final`, so every activity prints the same way. Subclasses fill in
`kind()` and `score()`. A fixed algorithm with steps filled in by subclasses is called the template method pattern.

**Interface or abstract class?**

- Start with an interface. A class can implement many interfaces but extend only one class, and tests can provide a
  fake implementation easily.
- Add an abstract class when several implementations share state or a fixed sequence of steps. It often implements
  the interface, as `Activity implements Gradable` does.

```mermaid
classDiagram
    accTitle: The worked example's types
    accDescr: The Gradable interface declares score and provides default passed and grade methods. The abstract class Activity implements Gradable, holds the title and a final report method, and leaves kind abstract. Quiz and Lab extend Activity. Lab overrides passed.
    class Gradable {
        <<interface>>
        +score() int
        +passed() boolean
        +grade() String
    }
    class Activity {
        <<abstract>>
        -title String
        +kind() String
        +report() String
    }
    class Quiz {
        +kind() String
        +score() int
    }
    class Lab {
        +kind() String
        +score() int
        +passed() boolean
    }
    Gradable <|.. Activity
    Activity <|-- Quiz
    Activity <|-- Lab
```

## Polymorphism and overriding

`for (Activity a : activities) a.report()` is one line of code, and it runs `Quiz.score()` for quizzes and
`Lab.score()` and `Lab.passed()` for labs. The method is chosen at run time from the object's class, not from the
variable's declared type (JLS 15.12.4.4). That is what lets you add a new activity type without changing the loop.

Rules for an overriding method (JLS 8.4.8.3):

- **Same name and parameter types.** Put `@Override` on it, so a typo becomes a compile error instead of a new,
  unused method:

  ```text
  Typo.java:6: error: method does not override or implement a method from a supertype
      @Override
      ^
  1 error
  ```

- **At least as much access.** An interface method is public, so the implementation must be `public` too:

  ```text
  Weaker.java:6: error: score() in Quiz cannot implement score() in Gradable
      int score() { return 90; }
          ^
    attempting to assign weaker access privileges; was public
  1 error
  ```

- **A compatible return type.** It may be a subtype of the original (a covariant return type).
- **No broader checked exceptions** than the overridden method declares. See "Exceptions: checked and unchecked, try-with-resources, chaining and what not to catch".

`super.passed()` calls the parent's version. `Lab` uses it to keep the default rule and add one of its own: a late
lab never passes.

**Static methods don't override.** A static method in a subclass with the same signature **hides** the parent's
one, and which one runs depends on the type named in the call. Line 4 shows `p.name()` running `Child.name` for a
`Parent p = new Child()`, while `Parent.kindOf()` and `Child.kindOf()` each run their own class's version. Private
methods are not inherited, so they cannot be overridden either.

## The diamond: two defaults with the same signature

If a class inherits the same default method from two unrelated interfaces, it is a compile error (JLS 8.4.8.4):

```text
Unrelated.java:4: error: types Timed and Proctored are incompatible;
class FinalExam implements Timed, Proctored { }
^
  class FinalExam inherits unrelated defaults for label() from types Timed and Proctored
1 error
```

The fix is to override the method and choose: call one with `Timed.super.label()`, or combine both, as `FinalExam`
does (line 3). A concrete method inherited from a superclass takes priority over an interface default (JLS 8.4.8),
so this conflict arises between interfaces.

## Composition over inheritance

`extends` couples your class to the parent's internals. `CountingTags extends HashSet` counts each tag in both
`add` and `addAll`, and reports 6 attempts for three tags (line 5). The reason is that `HashSet` inherits `addAll`
from `AbstractCollection`, whose documented implementation calls `add` for each element. So each tag is counted
twice. The bug comes from a parent class's implementation detail. `javac -Xlint:all` also warns that the subclass
silently became `Serializable`.

`CountingTagSet` **holds** a `HashSet` and forwards to it. Only its own methods count, so it reports 3, and a
change inside `HashSet` cannot break it. The rule of thumb:

- Inherit when the child really is a kind of the parent, and the parent was designed for extension (an abstract
  class with documented hooks).
- Otherwise, compose: keep a field of the other type and delegate. Combined with an interface, this gives wrappers
  such as the retrying notifier in this lesson's practice exercise.

## Common mistakes

- Leaving out `@Override`, so a misspelt method silently never runs.
- Making an interface method's implementation package-private.
- Calling an abstract or overridable method from a constructor (see the previous lesson).
- Expecting `static` methods to behave polymorphically.
- Extending a concrete JDK class such as `HashSet`, `ArrayList` or `Thread` to add behaviour.
- Deep hierarchies (`BaseEntity` → `AuditedEntity` → `SoftDeletedAuditedEntity` → ...) where every change ripples
  down.

## Worked example

`Polymorphism.java` grades a mix of quizzes and labs through one interface, resolves a default-method diamond, and
compares inheritance with composition.

```java
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

// An interface: what every gradable activity can do. Fields are implicitly public static final.
interface Gradable {
    int PASS_MARK = 60;

    int score();                                            // abstract: each class decides

    default boolean passed() { return score() >= PASS_MARK; }  // default method (Java 8)

    default String grade() { return band(score()); }

    private String band(int s) {                             // private interface method (Java 9)
        return s >= 90 ? "A" : s >= 75 ? "B" : s >= PASS_MARK ? "C" : "F";
    }

    static Gradable better(Gradable a, Gradable b) {         // static interface method (Java 8)
        return a.score() >= b.score() ? a : b;
    }
}

// An abstract class: shared state and a fixed report format; subclasses fill in the gaps.
abstract class Activity implements Gradable {
    private final String title;

    protected Activity(String title) { this.title = title; }

    abstract String kind();

    final String report() {                                  // final: subclasses cannot change the format
        return kind() + " '" + title + "': " + score() + " " + grade() + (passed() ? " passed" : " retry");
    }
}

class Quiz extends Activity {
    private final int correct, questions;

    Quiz(String title, int correct, int questions) {
        super(title);
        this.correct = correct;
        this.questions = questions;
    }

    @Override String kind() { return "quiz"; }
    @Override public int score() { return correct * 100 / questions; }
}

class Lab extends Activity {
    private final int testsPassed, tests;
    private final boolean late;

    Lab(String title, int testsPassed, int tests, boolean late) {
        super(title);
        this.testsPassed = testsPassed;
        this.tests = tests;
        this.late = late;
    }

    @Override String kind() { return late ? "late lab" : "lab"; }
    @Override public int score() { return testsPassed * 100 / tests; }
    @Override public boolean passed() { return !late && super.passed(); }  // reuse the default, add a rule
}

// Two interfaces with the same default method: the class must choose.
interface Timed { default String label() { return "timed"; } }
interface Proctored { default String label() { return "proctored"; } }

class FinalExam implements Timed, Proctored {
    @Override
    public String label() { return Timed.super.label() + " and " + Proctored.super.label(); }
}

// Instance methods are overridden; static methods are only hidden.
class Parent {
    static String kindOf() { return "Parent.kindOf"; }
    String name() { return "Parent.name"; }
}

class Child extends Parent {
    static String kindOf() { return "Child.kindOf"; }
    @Override String name() { return "Child.name"; }
}

// Inheritance that depends on the parent's internals: HashSet's addAll calls add.
class CountingTags extends HashSet<String> {
    int attempts = 0;
    @Override public boolean add(String tag) { attempts++; return super.add(tag); }
    @Override public boolean addAll(Collection<? extends String> tags) { attempts += tags.size(); return super.addAll(tags); }
}

// Composition: hold a set and forward to it. Only our own methods count.
class CountingTagSet {
    private final Set<String> tags = new HashSet<>();
    private int attempts = 0;

    boolean add(String tag) { attempts++; return tags.add(tag); }

    boolean addAll(Collection<String> more) {
        boolean changed = false;
        for (String tag : more) changed |= add(tag);
        return changed;
    }

    int attempts() { return attempts; }
    int size() { return tags.size(); }
}

public class Polymorphism {
    public static void main(String[] args) {
        List<Activity> activities = new ArrayList<>();
        activities.add(new Quiz("Records", 9, 10));
        activities.add(new Lab("REST client", 7, 10, false));
        activities.add(new Lab("JDBC", 8, 10, true));
        activities.add(new Quiz("Generics", 5, 10));
        for (Activity a : activities) System.out.println("1 " + a.report());   // one call, four behaviours

        Gradable best = Gradable.better(activities.get(1), activities.get(2));
        System.out.println("2 better of the labs: " + ((Activity) best).report() + "; PASS_MARK = " + Gradable.PASS_MARK);

        System.out.println("3 final exam: " + new FinalExam().label());

        Parent p = new Child();
        System.out.println("4 p.name(): " + p.name() + ", Parent.kindOf(): " + Parent.kindOf() + ", Child.kindOf(): " + Child.kindOf());

        CountingTags inherited = new CountingTags();
        inherited.addAll(List.of("java", "spring", "sql"));
        CountingTagSet composed = new CountingTagSet();
        composed.addAll(List.of("java", "spring", "sql"));
        System.out.println("5 three tags added: subclass counted " + inherited.attempts + ", composition counted " + composed.attempts());
    }
}
```

Output on JDK 25 (the same on JDK 21):

```text
1 quiz 'Records': 90 A passed
1 lab 'REST client': 70 C passed
1 late lab 'JDBC': 80 B retry
1 quiz 'Generics': 50 F retry
2 better of the labs: late lab 'JDBC': 80 B retry; PASS_MARK = 60
3 final exam: timed and proctored
4 p.name(): Child.name, Parent.kindOf(): Parent.kindOf, Child.kindOf(): Child.kindOf
5 three tags added: subclass counted 6, composition counted 3
```

What to notice:

- **Line 1:** one `report()` call gives four results. The late JDBC lab scores 80 (grade B) but is marked `retry`,
  because `Lab` overrides `passed()`.
- **Line 2:** the static `Gradable.better` compares through the interface, and `PASS_MARK` is read from the
  interface.
- **Line 4:** `p.name()` is chosen at run time; the static `kindOf()` is chosen by the class named in the call.
- **Line 5:** 6 against 3, the cost of depending on a parent's internals.

## Practice and self-review

1. Add an `Exam` activity that implements `Timed` and `Proctored` as well. What must it override?
2. Move `PASS_MARK` into `Activity` as a `protected static final` field. What changes for callers?
3. Fix `CountingTags` without composition. Why is that fix fragile?
4. The Practice room exercise for this lesson asks you to add retries to any notifier by composition.

Self-review: can you explain, without the code, why `CountingTags` reports 6?

## References

- [Java Programming Language Enhancements (Java SE 8): default methods and static interface methods](https://docs.oracle.com/javase/8/docs/technotes/guides/language/enhancements.html)
- [Java Language Changes by release (JDK 25 docs): private interface methods in Java SE 9](https://docs.oracle.com/en/java/javase/25/language/java-language-changes-release.html)
- [What's New in JDK 9: JEP 213 Milling Project Coin, private interface methods](https://docs.oracle.com/javase/9/whatsnew/toc.htm)
- [JLS 25, chapter 8: 8.1.1.1 abstract classes, 8.4.8 inheritance, overriding and hiding, 8.4.8.3 requirements, 8.4.8.4 inheriting methods with override-equivalent signatures](https://docs.oracle.com/javase/specs/jls/se25/html/jls-8.html)
- [JLS 25, chapter 9: 9.3 field declarations, 9.4 method declarations in interfaces](https://docs.oracle.com/javase/specs/jls/se25/html/jls-9.html)
- [JLS 25, chapter 15: 15.12.1 TypeName.super calls, 15.12.4.4 locating the method to invoke](https://docs.oracle.com/javase/specs/jls/se25/html/jls-15.html)
- [AbstractCollection (JDK 25 API): addAll calls add for each element](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/AbstractCollection.html)
- [HashSet (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/HashSet.html)
