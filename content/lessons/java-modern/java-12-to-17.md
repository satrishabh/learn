**Baseline:** Java 25; the code also runs on Java 21. **Prerequisites:** "Java 9 to 11: modules, collection factories,
var, HttpClient and the new String methods" in this topic.

## What you will learn

- What Java 12 to 17 added, and how each big language feature went through one or two **preview** releases before it
  became final.
- Switch expressions, text blocks, records, sealed classes and pattern matching for `instanceof`, in the form they took
  when they became final.
- Helpful `NullPointerException` messages, and why some show `<local7>` instead of a variable name.
- The library, JVM and security changes from these releases that a Java 11 to 17 migration meets.

Java 17 is the next LTS release after 11 in Oracle's support roadmap, so many teams moved straight from 11 to 17 and met
all of these at once. Interviewers often ask about records, sealed classes and the preview process.

## Six releases, and the preview process

Java 12 reached General Availability on 19 March 2019, 13 on 17 September 2019, 14 on 17 March 2020, 15 on
15 September 2020, 16 on 16 March 2021 and 17 on 14 September 2021.

A **preview feature** is complete but not yet permanent: it ships in a release so that developers can try it, and it
can change or be removed. You must opt in with `--enable-preview` (with `--release N` when compiling). Each of the five
language features below was previewed in one or two releases and then made final, sometimes with changes:

```mermaid
flowchart LR
  s1["switch expressions: preview 12 (JEP 325), 13 (JEP 354)"] --> s2["final in 14 (JEP 361)"]
  t1["text blocks: preview 13 (JEP 355), 14 (JEP 368)"] --> t2["final in 15 (JEP 378)"]
  p1["instanceof patterns: preview 14 (JEP 305), 15 (JEP 375)"] --> p2["final in 16 (JEP 394)"]
  r1["records: preview 14 (JEP 359), 15 (JEP 384)"] --> r2["final in 16 (JEP 395)"]
  c1["sealed classes: preview 15 (JEP 360), 16 (JEP 397)"] --> c2["final in 17 (JEP 409)"]
```

Java 17 also previewed pattern matching for `switch` (JEP 406); it became final later, and the next lesson covers it.

## Switch expressions (final in Java 14, JEP 361)

`switch` can now produce a value. `case A, B ->` labels do not fall through, a block uses `yield` to return its value,
and a switch expression over an enum must cover every constant (line 1 of the worked example):

```java
int weeks = switch (level) {
    case STARTER -> 2;
    case INTERMEDIATE, ADVANCED -> 4;
    case DEEP_DIVE -> { int base = 4; yield base * 2; }
};
```

The lesson "Control flow and methods: switch expressions, overloading, varargs and recursion" in the Java topic teaches
switch in depth.

## Text blocks (final in Java 15, JEP 378)

A text block starts with `"""` and a line break. The compiler removes the common indentation, so the block can be
indented with the code. Two escapes were added along the way: `\` at the end of a line joins it to the next line, and
`\s` is a space that is not stripped as trailing white space (line 2). JSON, SQL and HTML in tests stop needing `\n` and
`+`.

## Records (final in Java 16, JEP 395)

A record is a class for plain data: the compiler generates the constructor, accessors, `equals`, `hashCode` and
`toString`. A **compact constructor** validates the fields without repeating the assignments (line 3). Records are
final and their fields are final, so they are shallowly immutable.

## Sealed classes (final in Java 17, JEP 409)

`sealed interface Activity permits Reading, Quiz, Project` lists every class allowed to implement `Activity`; each must
be `final`, `sealed` or `non-sealed` (a record is implicitly final). The compiler and readers then know the full set of
cases. `Class.isSealed()` and `getPermittedSubclasses()` (both since 17) expose this at run time (line 4).

## Pattern matching for instanceof (final in Java 16, JEP 394)

`if (a instanceof Quiz q && q.questions() > 3)` tests the type and binds `q` in one step, with no cast. In Java 17 a
chain of these is how you handle each case of a sealed type, and it needs a final `throw` because the compiler cannot
prove the chain covers every case (line 4). Java 21's pattern matching for `switch` removes that `throw`. The lesson
"Records, enums and sealed types: modelling data with pattern matching" teaches records, sealed types and patterns
together.

## Helpful NullPointerException messages (JEP 358, Java 14)

A `NullPointerException` now says what was null: line 5 prints `Cannot invoke "Java12To17Tour$Lesson.slug()" because
"<local7>" is null`. JEP 358 shipped the message switched off by default; the JDK 15 release notes record that the
default of `-XX:ShowCodeDetailsInExceptionMessages` "was changed to 'true'". Local variable names appear only "if debug
information is included in the class file (via `javac -g`)". The `java Java12To17Tour.java` launcher compiled without it,
so the message shows a slot number; compiled with `javac -g`, the same line printed `because "missing" is null`.

## The rest of Java 12 to 17

- **Libraries:** `Collectors.teeing`, `String.indent` and `String.transform`, and compact number formatting (all 12);
  `Stream.toList` (16); enhanced pseudo-random number generators (JEP 356, 17). Line 6 shows the first four.
- **Garbage collectors:** ZGC (JEP 377) and Shenandoah (JEP 379) became production features in 15.
- **Encapsulation:** JDK internals were strongly encapsulated by default in 16 (JEP 396) and strongly encapsulated in 17
  (JEP 403), so code that reached into JDK internals by reflection fails on 17.
- **Tools and runtime:** `jpackage` (JEP 392, 16), hidden classes (JEP 371, 15), Nashorn removed (JEP 372, 15), the
  Security Manager deprecated for removal (JEP 411, 17), and always-strict floating point restored (JEP 306, 17).

## Common mistakes

- Calling a preview feature "new in Java 14": say when it became final, and with which JEP.
- Expecting the old `case X:` form inside a switch expression to stop falling through; only `->` labels do not fall
  through.
- Thinking a record is deeply immutable: a record holding a `List` still lets that list change unless you copy it.
- Adding a class to a sealed hierarchy without updating `permits`: it does not compile.
- Reading `<local7>` in an NPE message as a bug: the class was compiled without `-g`.
- Upgrading from 11 to 17 without checking for libraries that use JDK internals.

## Worked example

`Java12To17Tour.java` uses each final feature on Learn data: a switch expression over lesson levels, two text blocks,
a validated record, a sealed activity type handled with `instanceof` patterns, a helpful NPE message, and the smaller
library additions. Run it with `java Java12To17Tour.java`.

```java
import java.text.NumberFormat;
import java.util.List;
import java.util.Locale;
import java.util.stream.Collectors;
import java.util.stream.Stream;

public class Java12To17Tour {
    enum Level { STARTER, INTERMEDIATE, ADVANCED, DEEP_DIVE }

    // Records (Java 16): a compact constructor validates; equals, hashCode and toString are generated.
    record Lesson(String slug, int minutes) {
        Lesson {
            if (minutes <= 0) throw new IllegalArgumentException("minutes must be positive: " + minutes);
        }
    }

    // Sealed types (Java 17): only the listed classes may implement Activity.
    sealed interface Activity permits Reading, Quiz, Project {}
    record Reading(Lesson lesson) implements Activity {}
    record Quiz(int questions) implements Activity {}
    record Project(String name, int days) implements Activity {}

    // Pattern matching for instanceof (Java 16): test and bind in one step.
    static String describe(Activity a) {
        if (a instanceof Reading r) return "read " + r.lesson().slug();
        if (a instanceof Quiz q && q.questions() > 3) return "long quiz";
        if (a instanceof Quiz q) return "short quiz";
        if (a instanceof Project p) return "project " + p.name() + " (" + p.days() + " days)";
        throw new AssertionError(a);                              // not needed with a switch in Java 21
    }

    public static void main(String[] args) {
        // 1 switch expressions (Java 14): arrows, several labels, a value, and yield for blocks
        for (Level level : Level.values()) {
            int weeks = switch (level) {
                case STARTER -> 2;
                case INTERMEDIATE, ADVANCED -> 4;
                case DEEP_DIVE -> {
                    int base = 4;
                    yield base * 2;
                }
            };
            System.out.print((level.ordinal() == 0 ? "1 " : ", ") + level + "=" + weeks);
        }
        System.out.println();

        // 2 text blocks (Java 15): indentation stripped, \ joins lines, \s keeps a trailing space
        String json = """
                {
                  "slug": "records",
                  "title": "Records, \
                enums and sealed types"
                }
                """;
        String padded = """
                a\s
                b""";
        System.out.println("2 " + json.lines().count() + " lines, last char is newline " + json.endsWith("\n")
                + "; " + json.lines().skip(2).findFirst().orElseThrow().strip()
                + "; padded line lengths " + padded.lines().map(String::length).collect(Collectors.toList()));

        // 3 records
        Lesson a = new Lesson("records", 35), b = new Lesson("records", 35);
        String bad;
        try { new Lesson("empty", 0); bad = "none"; } catch (IllegalArgumentException e) { bad = e.getMessage(); }
        System.out.println("3 " + a + ", equal " + a.equals(b) + ", same hash " + (a.hashCode() == b.hashCode())
                + "; " + bad);

        // 4 sealed types and instanceof patterns
        List<Activity> plan = List.of(new Reading(a), new Quiz(5), new Quiz(2), new Project("tracker", 3));
        System.out.println("4 " + plan.stream().map(Java12To17Tour::describe).collect(Collectors.toList())
                + "; Activity is sealed " + Activity.class.isSealed() + ", permitted "
                + Stream.of(Activity.class.getPermittedSubclasses()).map(Class::getSimpleName).collect(Collectors.toList()));

        // 5 helpful NullPointerException messages (Java 14, on by default since Java 15)
        Lesson missing = null;
        try {
            System.out.println(missing.slug().length());
        } catch (NullPointerException e) {
            System.out.println("5 " + e.getMessage());
        }

        // 6 smaller library additions
        List<Integer> minutes = List.of(35, 30, 45, 20);
        String range = minutes.stream().collect(Collectors.teeing(                      // Java 12
                Collectors.minBy(Integer::compare), Collectors.maxBy(Integer::compare),
                (min, max) -> min.orElseThrow() + " to " + max.orElseThrow()));
        String compact = NumberFormat.getCompactNumberInstance(Locale.US, NumberFormat.Style.SHORT)
                .format(1_250_000);                                                       // Java 12
        List<String> upper = Stream.of("records", "sealed").map(s -> s.transform(t -> t.toUpperCase(Locale.ROOT)))
                .toList();                                                                // transform 12, toList 16
        System.out.println("6 teeing " + range + "; compact " + compact + "; " + upper
                + "; indent " + "x".indent(2).replace("\n", "|"));
    }
}
```

Output on JDK 25 (JDK 21 gives the same):

```text
1 STARTER=2, INTERMEDIATE=4, ADVANCED=4, DEEP_DIVE=8
2 4 lines, last char is newline true; "title": "Records, enums and sealed types"; padded line lengths [2, 1]
3 Lesson[slug=records, minutes=35], equal true, same hash true; minutes must be positive: 0
4 [read records, long quiz, short quiz, project tracker (3 days)]; Activity is sealed true, permitted [Reading, Quiz, Project]
5 Cannot invoke "Java12To17Tour$Lesson.slug()" because "<local7>" is null
6 teeing 20 to 45; compact 1M; [RECORDS, SEALED]; indent   x|
```

In line 2 the JSON text block has four lines, and the `\` joined the title onto one line. `a\s` keeps its trailing space,
so its length is 2.

## Practice and self-review

1. Rewrite line 1 as an old-style `switch` statement with `break`, and count the lines.
2. Add a fourth record to `Activity` without adding it to `permits`, and read the compiler error.
3. Compile the worked example with `javac -g` and with plain `javac`, and compare line 5.
4. The Practice room exercise for this lesson asks you to model learner activities with a sealed interface and records,
   and total their study time.

Self-review: which JEP made each of the five language features final, and in which release?

## References

- [JDK 17 project page (General Availability date)](https://openjdk.org/projects/jdk/17/)
- [JDK 14 project page](https://openjdk.org/projects/jdk/14/)
- [JEP 12: Preview Features](https://openjdk.org/jeps/12)
- [JEP 361: Switch Expressions](https://openjdk.org/jeps/361)
- [JEP 378: Text Blocks](https://openjdk.org/jeps/378)
- [JEP 395: Records](https://openjdk.org/jeps/395)
- [JEP 409: Sealed Classes](https://openjdk.org/jeps/409)
- [JEP 394: Pattern Matching for instanceof](https://openjdk.org/jeps/394)
- [JEP 358: Helpful NullPointerExceptions](https://openjdk.org/jeps/358)
- [JDK 15 release notes (ShowCodeDetailsInExceptionMessages on by default)](https://www.oracle.com/java/technologies/javase/15-relnote-issues.html)
- [JEP 403: Strongly Encapsulate JDK Internals](https://openjdk.org/jeps/403)
- [JEP 406: Pattern Matching for switch (Preview)](https://openjdk.org/jeps/406)
- [Class (JDK 25 API): isSealed and getPermittedSubclasses](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Class.html)
- [Collectors (JDK 25 API): teeing](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/stream/Collectors.html)
- [The java command (JDK 25): ShowCodeDetailsInExceptionMessages](https://docs.oracle.com/en/java/javase/25/docs/specs/man/java.html)
