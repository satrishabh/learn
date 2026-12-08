**Baseline:** Java 25; everything here works on Java 21 except the unnamed variable `_`, which needs Java 22.
**Prerequisites:** "Interfaces, inheritance and polymorphism: default methods, overriding and composition".

## What you will learn

- **Records** (since Java 16, JEP 395): data classes in one line, compact constructors, and why they are only
  shallowly immutable.
- **Enums** with fields, constructors and methods, and `EnumMap` and `EnumSet`.
- **Sealed interfaces and classes** (since Java 17, JEP 409): a closed list of subtypes that the compiler knows.
- **Pattern matching**:
  - `instanceof` patterns (since Java 16, JEP 394)
  - pattern matching for `switch` with `when` guards (since Java 21, JEP 441)
  - record patterns (since Java 21, JEP 440)
  - the unnamed variable `_` (since Java 22, JEP 456)
- How the compiler checks that a `switch` over a sealed type covers every case.

Where this shows up: request and response DTOs, events, domain values like `Money` or `Score`, and status
fields are records and enums in modern Java services. Sealed types with pattern matching replace
`if (x instanceof A) ... else if (x instanceof B)` chains. Interviews ask "record or class?", "are records
immutable?", "what does sealed give you?" and "why is `ordinal()` a bad database value?".

## Records

`record Video(String title, int seconds) implements Activity {}` declares a class that is implicitly `final`
(JLS 8.10), with:

- a private final field for each component, and a canonical constructor that sets them all;
- accessors named after the components: `title()`, not `getTitle()`;
- `equals`, `hashCode` and `toString` based on the components.

Two records with the same component values are equal. Line 2 of the worked example shows `equals` is `true`, `==`
is `false`, and a `HashSet` keeps one of the two. That makes records good map keys and good values to compare in
tests.

**Compact constructors** check and normalise the parameters before the fields are assigned. You write no
assignments: `Quiz { if (...) throw ...; title = title.strip(); }`. `Quiz` rejects an 11/10 score, so an invalid quiz
can never exist (line 3).

**Shallowly immutable.** The `Record` javadoc calls a record a "shallowly immutable, transparent carrier". The
fields can't be reassigned, but a `List` component can still be changed by whoever holds it. `Lab` copies its list
with `List.copyOf` in the compact constructor. Changing the caller's list afterwards doesn't affect the lab, and
the lab's own list refuses changes (lines 1 and 3).

A record can't declare instance fields beyond its components:

```text
RecordField.java:2: error: field declaration must be static
    private int views;
                ^
  (consider replacing field with record component)
1 error
```

It can have static fields, static and instance methods, and implement interfaces. It can't extend another class.

**Record or class?** Use a record when the value is its data: two objects with the same data are the same thing
(a score, a request, an event). Use a class when the object has an identity, or state that changes under rules
(a learner account, a shopping cart).

## Enums

An enum is a class with a fixed set of instances. Enum constants can have constructor arguments, fields and
methods, as `Level` has a label and the XP per lesson. You can't create more instances with `new` (JLS 8.9).

- `values()` lists the constants in declaration order. `valueOf("ADVANCED")` returns one by name, and throws
  `IllegalArgumentException` for an unknown name (line 6). Parsing user input needs a clear error message, which
  this lesson's practice exercise builds.
- A `switch` expression over an enum that lists every constant needs no `default`, as `Level.next()` shows. Adding
  a constant then makes the compiler point at each switch to update.
- **Don't store `ordinal()`** in a database or file. It is the constant's position in the declaration, so it changes
  when someone reorders or inserts a constant. The `Enum.ordinal` javadoc says most programmers will have no use
  for it. Store `name()`, or a code field of your own.
- **`EnumMap` and `EnumSet`** are maps and sets for enum keys. They are represented internally as arrays, and an
  `EnumMap` iterates in declaration order. Line 5 counts lessons per level with an `EnumMap`.

## Sealed types

A sealed interface or class lists every type allowed to extend it:

```java
sealed interface Activity permits Quiz, Lab, Video {}
```

Any other implementation is a compile error:

```text
NotPermitted.java:3: error: class is not allowed to extend sealed class: Activity (as it is not listed in its 'permits' clause)
record Poll(String title) implements Activity {}
^
1 error
```

Each permitted subclass must say how it continues the hierarchy: `final` (no subclasses), `sealed` (its own closed
list), or `non-sealed` (open again). Records and enums are implicitly final, so they need no keyword. A plain class
must choose (JLS 8.1.1.2):

```text
NoModifier.java:2: error: sealed, non-sealed or final modifiers expected
class Quiz implements Activity {}
^
1 error
```

```mermaid
classDiagram
    accTitle: The sealed Activity hierarchy
    accDescr: Activity is a sealed interface that permits exactly three records, Quiz, Lab and Video. Because the list is closed, a switch over Activity that handles all three needs no default branch.
    class Activity {
        <<sealed interface>>
    }
    class Quiz {
        <<record>>
        title String
        correct int
        questions int
    }
    class Lab {
        <<record>>
        title String
        failingTests List~String~
    }
    class Video {
        <<record>>
        title String
        seconds int
    }
    Activity <|.. Quiz
    Activity <|.. Lab
    Activity <|.. Video
```

Why it matters: the compiler now knows every kind of `Activity`. That is what makes the next section's switches
safe.

## Pattern matching

**`instanceof` patterns** test and bind in one step:
`if (a instanceof Quiz q && q.correct() < q.questions())` gives you `q`, already a `Quiz`, with no cast (line 4).

**Pattern matching for `switch`** chooses a case by type. **Record patterns** take the record apart in the case
label. **`when` guards** add a condition:

```java
case Quiz(String title, int correct, int questions) when correct == questions -> title + ": perfect";
case Quiz(String title, int correct, int questions) -> title + ": " + correct + "/" + questions;
```

The rules interviewers probe:

- **Exhaustiveness.** A switch over a sealed type must cover every permitted subtype, or have a `default`. Remove
  the `Video` case and javac says
  `the switch expression does not cover all possible input values`. If a new subtype appears after compilation, the
  switch throws `MatchException` at run time. The control-flow lesson shows this for enums.
- **Order matters.** Cases are tried from top to bottom, so put specific cases first. A case that can never match
  because an earlier one covers it is an error:

  ```text
  Dominated.java:7: error: this case label is dominated by a preceding case label
              case Quiz q when q.correct() == q.questions() -> "perfect";
                   ^
  1 error
  ```

- **`null`.** A pattern switch throws `NullPointerException` for a `null` selector unless it has `case null`.
- **Unnamed variables (Java 22, JEP 456).** Use `_` for a component you don't need:
  `o instanceof Video(String title, int _)`. On Java 21 it was a preview feature (JEP 443), and javac 21 rejects
  it: `unnamed variables are a preview feature and are disabled by default`. It compiles on Java 25.

Sealed types plus pattern switches give you a closed set of data types and functions over them that the compiler
checks. Adding a fourth activity type makes every incomplete switch fail to compile.

## Common mistakes

- Expecting a record holding a `List` or an array to be fully immutable. Copy it in the compact constructor.
- Writing `getTitle()` on a record. The accessor is `title()`.
- Saving `ordinal()`, or depending on the order of enum constants.
- Adding `default` to a switch over a sealed type "to be safe". It hides the compile error when a subtype is added.
- Putting a broad case before a specific one.
- Using records for entities whose state changes. A JPA entity, for example, needs a mutable class.

## Worked example

`Modelling.java` models learning activities as sealed records, gives feedback with a pattern switch, and counts
lessons by level with an enum and `EnumMap`.

```java
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

public class Modelling {
    // An enum: a fixed set of constants, each with its own data and behaviour.
    enum Level {
        STARTER("Starter", 10), INTERMEDIATE("Intermediate", 20), ADVANCED("Advanced", 40);

        private final String label;
        private final int xpPerLesson;

        Level(String label, int xpPerLesson) {
            this.label = label;
            this.xpPerLesson = xpPerLesson;
        }

        String label() { return label; }
        int xpPerLesson() { return xpPerLesson; }

        Level next() {
            return switch (this) {                       // exhaustive over the enum, no default
                case STARTER -> INTERMEDIATE;
                case INTERMEDIATE, ADVANCED -> ADVANCED;
            };
        }
    }

    // A sealed interface: only these three records may implement it.
    sealed interface Activity permits Quiz, Lab, Video {}

    // Records: the components are the state; equals, hashCode, toString and accessors are generated.
    record Quiz(String title, int correct, int questions) implements Activity {
        Quiz {                                           // compact constructor: check, then fields are assigned
            if (questions <= 0 || correct < 0 || correct > questions)
                throw new IllegalArgumentException("bad score " + correct + "/" + questions);
            title = title.strip();
        }
    }

    record Lab(String title, List<String> failingTests) implements Activity {
        Lab {
            failingTests = List.copyOf(failingTests);    // records are shallowly immutable: copy the list
        }
    }

    record Video(String title, int seconds) implements Activity {}

    // Pattern matching: record patterns take the record apart; guards (when) refine a case.
    static String feedback(Activity activity) {
        return switch (activity) {
            case Quiz(String title, int correct, int questions) when correct == questions -> title + ": perfect";
            case Quiz(String title, int correct, int questions) -> title + ": " + correct + "/" + questions;
            case Lab(String title, List<String> failing) when failing.isEmpty() -> title + ": all tests pass";
            case Lab(String title, List<String> failing) -> title + ": fix " + failing;
            case Video video -> video.title() + ": watched " + video.seconds() / 60 + " min";
        };                                               // no default: the compiler knows the three types
    }

    public static void main(String[] args) {
        List<String> failing = new ArrayList<>(List.of("testTimeout"));
        Lab lab = new Lab("REST client", failing);
        failing.add("testRetry");                        // changing the caller's list does not change the lab
        List<Activity> activities = List.of(new Quiz("  Records ", 10, 10), new Quiz("Generics", 6, 10),
                lab, new Lab("JDBC", List.of()), new Video("Sealed types", 480));
        for (Activity a : activities) System.out.println("1 " + feedback(a));

        Quiz a = new Quiz("Records", 10, 10), b = new Quiz("Records", 10, 10);
        Set<Quiz> unique = new HashSet<>(List.of(a, b));
        System.out.println("2 " + a + "; equals: " + a.equals(b) + ", ==: " + (a == b) + ", set size: " + unique.size());

        String copyResult;
        try { lab.failingTests().add("hack"); copyResult = "changed"; }
        catch (UnsupportedOperationException e) { copyResult = "UnsupportedOperationException"; }
        String badQuiz;
        try { new Quiz("Streams", 11, 10); badQuiz = "accepted"; }
        catch (IllegalArgumentException e) { badQuiz = e.getMessage(); }
        System.out.println("3 lab tests " + lab.failingTests() + ", adding to them: " + copyResult + "; 11/10 quiz: " + badQuiz);

        if (activities.get(1) instanceof Quiz q && q.correct() < q.questions()) {   // instanceof pattern
            System.out.println("4 retry " + q.title() + ", " + (q.questions() - q.correct()) + " wrong");
        }

        Map<Level, Integer> lessonsPerLevel = new EnumMap<>(Level.class);
        for (Level level : List.of(Level.ADVANCED, Level.STARTER, Level.STARTER, Level.INTERMEDIATE, Level.STARTER))
            lessonsPerLevel.merge(level, 1, Integer::sum);
        int xp = 0;
        for (var e : lessonsPerLevel.entrySet()) xp += e.getKey().xpPerLesson() * e.getValue();
        System.out.println("5 lessons per level " + lessonsPerLevel + ", total xp " + xp
                + "; after STARTER comes " + Level.STARTER.next().label());

        String parsed;
        try { parsed = Level.valueOf("BEGINNER").label(); }
        catch (IllegalArgumentException e) { parsed = e.getMessage(); }
        System.out.println("6 Level.valueOf(\"INTERMEDIATE\"): " + Level.valueOf("INTERMEDIATE") + "; Level.valueOf(\"BEGINNER\"): " + parsed);
    }
}
```

Output on JDK 25 (the same on JDK 21):

```text
1 Records: perfect
1 Generics: 6/10
1 REST client: fix [testTimeout]
1 JDBC: all tests pass
1 Sealed types: watched 8 min
2 Quiz[title=Records, correct=10, questions=10]; equals: true, ==: false, set size: 1
3 lab tests [testTimeout], adding to them: UnsupportedOperationException; 11/10 quiz: bad score 11/10
4 retry Generics, 4 wrong
5 lessons per level {STARTER=3, INTERMEDIATE=1, ADVANCED=1}, total xp 90; after STARTER comes Intermediate
6 Level.valueOf("INTERMEDIATE"): INTERMEDIATE; Level.valueOf("BEGINNER"): No enum constant Modelling.Level.BEGINNER
```

What to notice:

- **Line 1:** the guard picks `perfect` for 10/10. The REST client lab lists one failing test, because the
  `testRetry` added to the caller's list later was never copied in.
- **Line 2:** the generated `toString`, and value equality: the set keeps one quiz.
- **Line 5:** the `EnumMap` prints in declaration order, not insertion order, and 3×10 + 1×20 + 1×40 = 90 XP.
- **Line 6:** `valueOf` is exact and case-sensitive.

## Practice and self-review

1. Add a `Poll` record to `Activity`. Which lines fail to compile, and what do the messages say?
2. Rewrite `feedback` with `if`/`instanceof` chains. What does the compiler no longer check for you?
3. Give `Level` a `code` field (`"S"`, `"I"`, `"A"`) and a static `fromCode(String)` method. Why is it safer to store
   than `ordinal()`?
4. The Practice room exercises for this lesson ask you to stop an order from changing after creation, to let the
   compiler find a missing payment type, and to turn status strings into an enum with allowed transitions.

Self-review: can you explain why a switch over a sealed interface needs no `default`, and what happens at run time
if a new subtype appears anyway?

## References

- [Java Language Changes by release (JDK 25 docs): records 16 (JEP 395), instanceof patterns 16 (JEP 394), sealed classes 17 (JEP 409), record patterns and switch patterns 21 (JEP 440, 441), unnamed variables 22 (JEP 456; preview JEP 443 in 21)](https://docs.oracle.com/en/java/javase/25/language/java-language-changes-release.html)
- [JLS 25, chapter 8: 8.1.1.2 sealed classes, 8.9 enum classes, 8.10 record classes](https://docs.oracle.com/javase/specs/jls/se25/html/jls-8.html)
- [JLS 25, 14.11.1: switch blocks, exhaustiveness and dominance](https://docs.oracle.com/javase/specs/jls/se25/html/jls-14.html#jls-14.11.1)
- [JLS 25, 15.28.2: MatchException at run time](https://docs.oracle.com/javase/specs/jls/se25/html/jls-15.html#jls-15.28.2)
- [Record (JDK 25 API): shallowly immutable, transparent carrier](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Record.html)
- [Enum (JDK 25 API): ordinal, valueOf](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Enum.html)
- [EnumMap (JDK 25 API): natural order, arrays internally](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/EnumMap.html)
- [Records (JDK 25 language guide)](https://docs.oracle.com/en/java/javase/25/language/records.html)
- [Sealed classes and interfaces (JDK 25 language guide)](https://docs.oracle.com/en/java/javase/25/language/sealed-classes-interfaces.html)
- [Pattern matching for switch (JDK 25 language guide)](https://docs.oracle.com/en/java/javase/25/language/pattern-matching-switch.html)
- [Record patterns (JDK 25 language guide)](https://docs.oracle.com/en/java/javase/25/language/record-patterns.html)
- [Unnamed variables and patterns (JDK 25 language guide)](https://docs.oracle.com/en/java/javase/25/language/unnamed-variables-patterns.html)
