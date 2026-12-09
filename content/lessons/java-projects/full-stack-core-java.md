**Baseline:** Java 21 (any JDK 21 build, such as Temurin); the module and test layout uses Maven with JUnit 6.
**Prerequisites:** "JDK setup and basics" and "Build tools: Maven and Gradle side by side, dependencies, scopes and the wrapper".

## What you will learn
This first lesson of the full-stack track follows your code from a `.java` file to a running program. You will
organise a small project that anyone can build and test outside an IDE, keep parsing, validation and business
rules apart, and avoid two classic traps: regular expressions where you meant plain text, and "immutable"
classes that aren't.

## From source to a running program
Three parts of the JDK take part, and each fails in its own way:

- **`javac`** compiles source to **bytecode** in `.class` files, one per class. A nested class gets its own file,
  such as `ContactCheck$Report.class`. Type errors stop here, before anything runs.
- **Class loaders** find `.class` files on the class path (or module path) and load each class **the first time
  it is used**, not at startup. A missing class therefore fails late, with `NoClassDefFoundError`, perhaps hours
  after the program started.
- **The JVM** verifies the bytecode, interprets it, and compiles hot methods to machine code with its JIT compiler.

Each Java release has its own class-file version: 65 for Java 21. An older JVM refuses newer class files with
`UnsupportedClassVersionError`. Compile with `--release` set to the oldest Java your users run, and set the
same release in the build file (`maven.compiler.release` in Maven), so the IDE, your laptop and CI agree.

## Packages, modules and a build anyone can run
**Packages** group classes by responsibility and match the folder layout. A class or method with no access
modifier is **package-private**: visible only inside its package. That is the first tool for hiding details.

A **module** adds a boundary the compiler and the JVM enforce. `module-info.java` names the packages other
modules may use. A `public` class in a package that isn't exported is still invisible outside the module:

```text
contacts/
  pom.xml
  src/main/java/module-info.java
  src/main/java/com/sarvaikam/contacts/validation/ContactRules.java
  src/main/java/com/sarvaikam/contacts/report/Printer.java
  src/test/java/com/sarvaikam/contacts/validation/ContactRulesTest.java
```

```java
module com.sarvaikam.contacts {
    exports com.sarvaikam.contacts.validation;   // the public API
    // com.sarvaikam.contacts.report is not exported: other modules can't use it
}
```

Add a module when a boundary must hold, such as a library that others depend on. Packages alone are enough for
most applications. Either way, the build file, not your IDE, is the definition of the project: `mvn package`
on a clean checkout must compile, test and package it. Use the debugger to inspect values at a breakpoint
before you change code to "fix" a bug you have only guessed at.

## Parse, validate, decide
Keep three jobs apart, so you can test each one alone:

1. **Parse** text into fields.
2. **Validate** each field against explicit rules, with a clear message for each rule. A pattern such as
   `[^@\s]+@[^@\s]+\.[a-z]{2,}` is a **format check**: it can't prove the mailbox exists. Only a confirmation
   email does that.
3. **Apply business rules** that need more context, such as "each email address appears only once".

Know which `String` methods take a **regular expression**. `replace` is literal, but `replaceAll`, `split` and
`matches` treat their argument as a regex, where `.` means "any character" and `|` means "or". Wrap literal text
in `Pattern.quote`, and compile a pattern you reuse once, into a `static final` field.

A `final` field stops the **reference** being reassigned. The object it points to can still change. A class that
stores a caller's `List` is only immutable if it copies it, for example with `List.copyOf`, which also returns an
unmodifiable list.

Unit tests cover the empty, valid and malformed cases of each rule, and run on every build:

```java
@Test
void rejectsMalformedInput() {
    assertEquals("expected name|email", ContactRules.check(1, "Ravi ravi@example.com").problem());
}
```

## Worked example
Save as `ContactCheck.java`.

```java
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

public class ContactCheck {
    record Contact(String name, String email) {}

    /** What happened to one input line: a contact, or the reason it was rejected. */
    record Outcome(int line, Contact contact, String problem) {
        boolean accepted() { return contact != null; }
    }

    // A format check only. It cannot tell whether the mailbox exists.
    static final Pattern EMAIL = Pattern.compile("[^@\\s]+@[^@\\s]+\\.[a-z]{2,}");

    /** Parsing and validation: one line in, one outcome out, no shared state. */
    static Outcome check(int line, String text) {
        if (text.isBlank()) return new Outcome(line, null, "blank line");
        String[] fields = text.split(Pattern.quote("|"), -1);   // "|" is special in a regex
        if (fields.length != 2) return new Outcome(line, null, "expected name|email");
        String name = fields[0].strip();
        String email = fields[1].strip().toLowerCase(Locale.ROOT);
        if (name.isEmpty()) return new Outcome(line, null, "name is blank");
        if (!EMAIL.matcher(email).matches()) return new Outcome(line, null, "email format is invalid: " + email);
        return new Outcome(line, new Contact(name, email), null);
    }

    /** Business rule: an email address may appear only once. */
    static List<Outcome> checkAll(List<String> lines) {
        Set<String> seen = new HashSet<>();
        List<Outcome> outcomes = new ArrayList<>();
        for (int i = 0; i < lines.size(); i++) {
            Outcome outcome = check(i + 1, lines.get(i));
            if (outcome.accepted() && !seen.add(outcome.contact().email())) {
                outcome = new Outcome(outcome.line(), null, "duplicate email: " + outcome.contact().email());
            }
            outcomes.add(outcome);
        }
        return outcomes;
    }

    /** Immutable: copies the list it is given, so later changes by the caller can't reach it. */
    static final class Report {
        private final List<Outcome> outcomes;

        Report(List<Outcome> outcomes) {
            this.outcomes = List.copyOf(outcomes);   // final alone would only fix the reference
        }

        void print() {
            for (Outcome o : outcomes) {
                System.out.println("line " + o.line() + ": "
                        + (o.accepted() ? "ok " + o.contact().email() : "rejected (" + o.problem() + ")"));
            }
            long ok = outcomes.stream().filter(Outcome::accepted).count();
            System.out.println("accepted " + ok + " of " + outcomes.size());
        }
    }

    public static void main(String[] args) {
        List<String> input = new ArrayList<>(List.of(
                "Asha Rao | Asha@Example.com",
                "   ",
                "Ravi Kumar ravi@example.com",
                "Meera | meera@example",
                " | nobody@example.com",
                "A. Rao | asha@example.com",
                "Kiran | kiran.s@example.org"));

        List<Outcome> outcomes = checkAll(input);
        Report report = new Report(outcomes);
        outcomes.clear();                            // the caller's list changes; the report's copy doesn't
        report.print();

        System.out.println("split(\"|\"):  " + Arrays.toString("ab|cd".split("|")));
        System.out.println("replace:     " + "v1.2.3".replace(".", "-"));
        System.out.println("replaceAll:  " + "v1.2.3".replaceAll(".", "-"));
    }
}
```

Compile with `javac --release 21 ContactCheck.java`, then run `java ContactCheck`. Expected output:

```text
line 1: ok asha@example.com
line 2: rejected (blank line)
line 3: rejected (expected name|email)
line 4: rejected (email format is invalid: meera@example)
line 5: rejected (name is blank)
line 6: rejected (duplicate email: asha@example.com)
line 7: ok kiran.s@example.org
accepted 2 of 7
split("|"):  [a, b, |, c, d]
replace:     v1-2-3
replaceAll:  ------
```

Line 6 passed validation but broke the business rule, because emails are normalised to lower case first. The
report still printed all seven lines after `outcomes.clear()`, because it holds its own copy. The last three
lines show the regex trap: `"|"` and `"."` match far more than the literal character.

## Practice and self-review
- List the `.class` files `javac` wrote. Then run `java -Xlog:class+load ContactCheck` and find when
  `ContactCheck$Report` is loaded. Is it at startup?
- Change `List.copyOf(outcomes)` to `outcomes`. What does the report print now, and why didn't `final` help?
- Split the example into the `contacts` layout above, with `ContactRules` in the exported package and the report
  in `report`. Add tests for blank, valid and malformed input, and run `mvn package` from a terminal.
- `asha@example.co` passes the pattern. Does that prove anyone can receive mail there? What would?
- Explain in three sentences what the compiler, the class loader and the JVM each do.

## References
- [The javac command (Java 21)](https://docs.oracle.com/en/java/javase/21/docs/specs/man/javac.html)
- [Understanding Java modules (dev.java)](https://dev.java/learn/modules/intro/)
- [`Pattern` (Java 21 API)](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/regex/Pattern.html)
- [JUnit user guide](https://docs.junit.org/)
