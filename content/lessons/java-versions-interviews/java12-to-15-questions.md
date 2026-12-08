**Baseline:** Java 12 (March 2019) to Java 15 (15 September 2020); the example runs on Java 21 with no preview features. **Prerequisites:** the previous lesson. The Java topic's lessons "Control flow and methods: switch expressions, overloading, varargs and recursion" and "Strings and text: immutability, StringBuilder, text blocks, formatting and Unicode" show these features in everyday code.

"Java 15 interview questions" usually means the features that became final between 12 and 15, plus the ones that were only previews then. The trap is in the second group: if you say "Java 15 has records", a good interviewer will ask "final, or preview?"

## The Java 12 to 15 timeline

| Feature | Preview | Final | Final JEP |
|---|---|---|---|
| Switch expressions | 12, 13 | **14** | 361 |
| Text blocks | 13, 14 | **15** | 378 |
| Helpful `NullPointerException` messages | (not a preview) | **14**, on by default from **15** | 358 |
| Pattern matching for `instanceof` | 14, 15 | 16 | 394 |
| Records | 14, 15 | 16 | 395 |
| Sealed classes | 15, 16 | 17 | 409 |
| ZGC | experimental in 11 | **15** (production) | 377 |
| Shenandoah | experimental in 12 | **15** (production) | 379 |

Also in this window: `Collectors.teeing`, `String.indent` and `transform`, and `Files.mismatch` (12); hidden classes for frameworks that generate classes (15, JEP 371). And removals: the CMS collector (14, JEP 363), Pack200 (14, JEP 367), the Nashorn JavaScript engine (15, JEP 372), and the Solaris and SPARC ports (15, JEP 381). Biased locking was disabled by default and deprecated in 15 (JEP 374).

## Switch expressions

- A `switch` can now be an **expression** that produces a value, and either form can use **arrow labels** (`case A, B ->`), which never fall through.
- In a block on the right of an arrow, you return the value with `yield`, not `return` (`return` would leave the enclosing method). `yield` replaced the `break value` of the first preview.
- A switch **expression** must be exhaustive. For an enum, covering every constant is enough, with no `default`. If a constant is added later and the code isn't recompiled, the compiler-generated default throws at run time instead of silently doing nothing.
- The old statement form, with colons, still falls through.

## Text blocks

- A text block starts with `"""` and a line break. The compiler removes the **incidental indentation**: the common leading white space, measured including the closing delimiter's line. So you can move the closing `"""` left to keep indentation in the string.
- Trailing spaces on each line are stripped, and every line terminator becomes `\n`, whatever the source file used.
- Two escapes were added in Java 14's preview: `\<line-end>` joins the next line without a newline, and `\s` is a single space that survives stripping.
- A text block is a constant expression of type `String`, exactly like a literal. There's no interpolation; use `formatted()` (15).

## Helpful NullPointerExceptions

Before Java 14, an NPE in `a.b().c().d()` told you only the line. JEP 358 makes the JVM describe the null: `Cannot invoke "String.length()" because the return value of "Order.email()" is null`. It was off by default in 14 and switched on by default in 15. Local variable **names** appear only if the class was compiled with `-g`; otherwise the message says `"<local4>"`. The Java 15 release notes warn that these messages can leak code details if you show exception messages to users.

## Starter questions

**Q: What is the difference between a switch statement and a switch expression?**
A switch expression produces a value, so you can assign or return it, and it must handle every possible input. A statement just runs code. Arrow labels can be used in both, and they don't fall through. Switch expressions became final in Java 14 (JEP 361).

**Q: What problem do text blocks solve?**
Multi-line strings such as JSON, SQL and HTML, without `\n` and `+` on every line or escaped quotes. They became final in Java 15 (JEP 378).

**Q: What did helpful NullPointerExceptions change?**
The message now names the expression that was null, such as a field, a method's return value or an array element. That saves the "which of these four calls returned null?" debugging step.

**Q: Were records part of Java 15?**
Only as a preview, which needed `--enable-preview`. Records became final in Java 16 and sealed classes in Java 17, so Java 17 is the first LTS with both.

## Beginner questions

**Q: Why is `yield` needed? Why not `return`?**
`return` in a switch block would return from the enclosing method. `yield` gives the value of the switch expression and nothing else. It's only needed in blocks: `case FRI -> 6;` yields implicitly.

**Q: How does the compiler decide how much indentation to strip from a text block?**
It finds the smallest indentation among the non-blank content lines and the closing delimiter line, and removes that much from every line. Moving the closing `"""` to the left keeps more indentation in the result.

**Q: What does `\` at the end of a text block line do? And `\s`?**
`\` at the end of a line suppresses the newline, so a long line can be wrapped in the source. `\s` is a space that isn't stripped as trailing white space, useful for fixed-width output.

## Intermediate questions

**Q: Is a switch expression over an enum safe if someone adds a constant?**
Safer than a statement. If the switch has no `default`, adding a constant makes the expression non-exhaustive and the next compile fails, pointing at every place to update. Code compiled against the old enum throws at run time on the new constant, rather than skipping it. Which error depends on the class-file version it was compiled for: `IncompatibleClassChangeError` for Java 14 to 20 (JEP 361), and `MatchException` from Java 21 (JEP 441). Adding a `default` removes that compile-time check, so leave it out when you want it.

**Q: Why might you turn helpful NPE messages off?**
They include code details such as field and method names. If an application echoes `exception.getMessage()` to users, an attacker learns about internal structure. The fix is to stop sending raw exception messages to clients; the flag `-XX:-ShowCodeDetailsInExceptionMessages` exists if you can't.

**Q: In Java 15, which low-pause collectors were production-ready, and what was the default?**
ZGC (JEP 377) and Shenandoah (JEP 379) both became production features in 15. G1 remained the default, as it has been since Java 9. Before relying on a collector, check that your JDK build supports it: `java -XX:+UseShenandoahGC -version` fails fast if it doesn't.

**Q: Why was CMS removed in Java 14?**
It was deprecated in Java 9 (JEP 291) because it was costly to maintain and G1 covered its use case. After the removal (JEP 363), Java 14 ignored `-XX:+UseConcMarkSweepGC` with a warning and used the default collector. Obsolete flags don't stay tolerated for ever: on Java 21 the same flag is an `Unrecognized VM option` and the JVM refuses to start. Teams upgrading from 8 must remove CMS flags and retune.

## Final-round questions

**Q: You're upgrading a service from 11 to 21. Which Java 12 to 15 changes could affect it, even if you don't use the new syntax?**
CMS is gone, and on 21 a leftover `-XX:+UseConcMarkSweepGC` stops the JVM from starting. Nashorn is gone, so `getEngineByName("nashorn")` returns `null`. Biased locking was disabled, which changed the performance of uncontended `synchronized` code in some old applications. Helpful NPE messages change exception text, which breaks tests or alerts that match exact messages.

**Q: Would you have adopted records in Java 15 production code?**
No. Preview features need `--enable-preview` on both `javac` and `java`, tie class files to that exact release, and can change. Records did change between previews: the second preview (JEP 384) refined them and added support for more kinds of local classes and interfaces. Use preview features in experiments, give feedback, and adopt them when final.

**Q: A team's SQL lives in text blocks. What do you review?**
Injection first: a text block is just a string, so `formatted()` with user input is as unsafe as `+`. Use bind parameters. Then white space: if the SQL is compared in tests, check incidental indentation and trailing `\s`. Then whether large SQL belongs in a resource file, so DBAs can read it.

## Worked example

Save as `Java15Features.java`.

```java
import java.util.*;
import java.util.stream.*;

public class Java15Features {
    enum Day { MON, TUE, WED, THU, FRI, SAT, SUN }

    static int workHours(Day day) {
        return switch (day) {                    // Java 14: a switch that yields a value
            case SAT, SUN -> 0;                  // arrow labels never fall through
            case FRI -> 6;
            default -> {
                int base = 8;
                yield base;                      // a block yields its value with yield, not return
            }
        };
    }

    static String oldStyle(int code) {
        String result;
        switch (code) {                          // the classic statement form still falls through
            case 1:
                result = "one";
            case 2:
                result = "two";
                break;
            default:
                result = "other";
        }
        return result;
    }

    static class Order {
        private final String email;
        Order(String email) { this.email = email; }
        String email() { return email; }
    }

    public static void main(String[] args) {
        System.out.println(Arrays.stream(Day.values()).mapToInt(Java15Features::workHours).sum());
        System.out.println(oldStyle(1));

        String json = """
                {
                  "name": "asha",
                  "role": "admin"
                }\
                """;                             // Java 15: the closing delimiter sets the indentation
        System.out.println(json.lines().count() + " lines, starts with '" + json.charAt(0) + "'");
        String sql = """
                SELECT id \s
                FROM orders \
                WHERE paid""";
        System.out.println(sql.replace(" ", "."));

        System.out.println("%s owes %d".formatted("ravi", 12));   // Java 15
        System.out.println("x".indent(2).replace(" ", "_").replace("\n", "|"));  // Java 12
        double mean = Stream.of(3, 9, 6).collect(Collectors.teeing(            // Java 12
                Collectors.counting(), Collectors.summingInt(n -> n), (count, sum) -> (double) sum / count));
        System.out.println(mean);

        try {
            new Order(null).email().length();
        } catch (NullPointerException e) {
            System.out.println(e.getMessage());  // Java 14 helpful message, on by default since 15
        }
    }
}
```

Run `java Java15Features.java`. Expected output:

```text
38
two
4 lines, starts with '{'
SELECT.id..
FROM.orders.WHERE.paid
ravi owes 12
__x|
6.0
Cannot invoke "String.length()" because the return value of "Java15Features$Order.email()" is null
```

`oldStyle(1)` returns `two` because the statement form fell through from `case 1`. In the SQL, the space before `\s` is kept because it is no longer trailing, so `id` is followed by two spaces. The NPE message names a method's return value, which doesn't depend on `-g`.

## Practise it

**Practice:** Take a method from your own code that maps an enum with an old-style `switch` statement and rewrite it as a switch expression with no `default`. Add a new constant to the enum and read the compile error. Then explain, in one minute, the difference between that and a `default` branch.

## References
- [JEP 361: Switch Expressions](https://openjdk.org/jeps/361)
- [JEP 378: Text Blocks](https://openjdk.org/jeps/378)
- [JEP 358: Helpful NullPointerExceptions](https://openjdk.org/jeps/358)
- [JDK 15 release notes (Oracle)](https://www.oracle.com/java/technologies/javase/15-relnote-issues.html)
