**Baseline:** Java 25; everything here behaves the same on Java 21. **Prerequisites:** "Interfaces, inheritance and
polymorphism: default methods, overriding and composition".

## What you will learn

- The exception hierarchy, and which exceptions are checked (the compiler makes you handle them) and which are
  unchecked.
- `throw`, `throws`, `try`, `catch` and `finally`, including catch order and multi-catch (Java 7).
- try-with-resources (Java 7): resources closed in reverse order, and suppressed exceptions from `close()`.
- Custom exceptions that keep their cause, so the real reason for a failure is never lost.
- Helpful `NullPointerException` messages (JEP 358, on by default since Java 15).
- What not to catch, and the mistakes that hide bugs.

Where this shows up: every file, network and database call can fail. Spring turns exceptions into HTTP error
responses and rolls back transactions on them. Interviews ask "checked or unchecked?", "what does
try-with-resources do with an exception from `close()`?", "can `finally` change a return value?" and "should you
catch `Exception`?".

## The hierarchy: checked and unchecked

Everything you can throw extends `Throwable`. The JLS (11.1.1) splits the classes into two groups:

- **Unchecked:** "The unchecked exception classes are the run-time exception classes and the error classes", that is
  `RuntimeException`, `Error` and their subclasses.
- **Checked:** everything else: `Exception` and its subclasses other than `RuntimeException`, such as `IOException`.

```mermaid
classDiagram
    accTitle: The exception hierarchy
    accDescr: Throwable has two subclasses, Error and Exception. VirtualMachineError extends Error, and OutOfMemoryError and StackOverflowError extend VirtualMachineError; these are unchecked. IOException extends Exception and is checked. RuntimeException extends Exception and is unchecked, with subclasses IllegalArgumentException, IllegalStateException and NullPointerException. NumberFormatException extends IllegalArgumentException.
    class Throwable
    class Error {
        <<unchecked>>
    }
    class Exception {
        <<checked>>
    }
    class VirtualMachineError {
        <<unchecked>>
    }
    class OutOfMemoryError {
        <<unchecked>>
    }
    class StackOverflowError {
        <<unchecked>>
    }
    class IOException {
        <<checked>>
    }
    class RuntimeException {
        <<unchecked>>
    }
    class IllegalArgumentException {
        <<unchecked>>
    }
    class IllegalStateException {
        <<unchecked>>
    }
    class NullPointerException {
        <<unchecked>>
    }
    class NumberFormatException {
        <<unchecked>>
    }
    Throwable <|-- Error
    Throwable <|-- Exception
    Error <|-- VirtualMachineError
    VirtualMachineError <|-- OutOfMemoryError
    VirtualMachineError <|-- StackOverflowError
    Exception <|-- IOException
    Exception <|-- RuntimeException
    RuntimeException <|-- IllegalArgumentException
    RuntimeException <|-- IllegalStateException
    RuntimeException <|-- NullPointerException
    IllegalArgumentException <|-- NumberFormatException
```

A checked exception must be caught, or declared in the method's `throws` clause, wherever it can escape a method.
`Files.readString` declares `throws IOException`, so this does not compile:

```text
Unreported.java:6: error: unreported exception IOException; must be caught or declared to be thrown
        return Files.readString(p);
                               ^
1 error
```

**Which kind should your own exception be?** Oracle's exceptions tutorial gives the rule: "If a client can reasonably
be expected to recover from an exception, make it a checked exception. If a client cannot do anything to recover from
the exception, make it an unchecked exception."

- A bad line in a file a learner uploaded: the caller can report it and carry on. Checked (`ImportException` in the
  worked example).
- A percent of 140 passed to a constructor: the calling code has a bug. Unchecked (`IllegalArgumentException`).
- A method called in the wrong state, such as `next()` on a finished iterator: `IllegalStateException`.

Overriding meets this rule too: an overriding method may not declare checked exceptions broader than the method it
overrides (JLS 8.4.8.3). Unchecked exceptions are not restricted.

## throw, catch and finally

`throw` raises an exception, and the nearest enclosing `catch` whose type matches handles it. If none matches, the
exception leaves the method and the search continues in the caller.

**Catch order.** Clauses are tried top to bottom, so a subclass must come before its parent. The other way round, the
second clause could never run, and javac rejects it (`NumberFormatException` extends `IllegalArgumentException`):

```text
Order.java:7: error: exception NumberFormatException has already been caught
        } catch (NumberFormatException e) {
          ^
1 error
```

**Multi-catch (Java 7).** `catch (IOException | SQLException e)` handles several types with one block. The
alternatives must be unrelated: "It is a compile-time error if a union of types contains two alternatives Di and Dj
(i ≠ j) where Di is a subtype of Dj" (JLS 14.20). Catch the parent alone instead:

```text
Multi.java:5: error: Alternatives in a multi-catch statement cannot be related by subclassing
        } catch (NumberFormatException | IllegalArgumentException e) {
                                         ^
  Alternative NumberFormatException is a subclass of alternative IllegalArgumentException
1 error
```

The parameter of a multi-catch is implicitly `final`, so you cannot assign to `e`.

**finally** runs whether the `try` block finishes normally, returns or throws. It runs before the method actually
returns (line 3 of the worked example). Use it for clean-up that has no `close()` method, such as resetting a flag.

Never `return` from `finally`. The JLS says that if the `finally` block completes abruptly, "the try statement
completes abruptly for the same reason" (14.20.2), so a `return` there throws away the exception that was on its way
out. `javac -Xlint:finally` warns about it:

```text
Swallow.java:16: warning: [finally] finally clause cannot complete normally
        }
        ^
1 warning
```

The method that throws `IllegalStateException("lost")` and returns 0 from `finally` just returns 0: the failure
disappears.

## try-with-resources (Java 7)

Anything that implements `AutoCloseable` can be declared in the parentheses after `try`, and is closed when the block
ends, however it ends.

```mermaid
flowchart LR
    accTitle: Order of events in try-with-resources
    accDescr: Resources open left to right, file then db. The body runs. Resources close in reverse order, db then file. If the body threw and a close also threw, the close exception is added to the body exception as suppressed, and the body exception reaches the catch.
    A["open file"] --> B["open db"] --> C["body runs, may throw"] --> D["close db"] --> E["close file"] --> F["catch sees the body's exception, close failures in getSuppressed()"]
```

- **Reverse order.** "Resources are closed in the reverse order from that in which they were initialized" (JLS
  14.20.3), so `db`, opened second, closes first.
- **Suppressed exceptions.** If the body throws and `close()` also throws, the body's exception wins, and the one from
  `close()` is added to it as suppressed (JLS 14.20.3.1). Read them with `getSuppressed()`; stack traces print them
  underneath. With a `finally` block written by hand, an exception from `close()` replaces the original one.
- **Java 9:** an existing variable that is `final` or effectively final can be used directly, as in `try (reader)`
  (JEP 213).
- `AutoCloseable.close()` is "not required to be idempotent", unlike `Closeable.close()`. Close each resource once.

Use try-with-resources for files, streams, sockets, JDBC connections and statements, and locks wrapped in a closeable
helper.

## Custom exceptions and chaining

A custom exception is a class that extends `Exception` (checked) or `RuntimeException` (unchecked). Give it:

- **A clear message** with the details a reader needs, such as `line 2: bad value`.
- **A constructor that takes a cause.** `Throwable(String message, Throwable cause)` has existed since Java 1.4. The
  Javadoc calls this the "chained exception facility": each exception can carry the one that caused it.
- **Fields** for data the caller acts on, like `lineNumber()`.
- `serialVersionUID`, because `Throwable` is `Serializable`. `javac -Xlint:all` warns if it is missing.

When you catch a low-level exception and throw your own, pass the original as the cause. The Javadoc notes that the
cause's message "is not automatically incorporated" into yours, so the cause object is the only record of it. Line 1
of the worked example reads it back with `getCause()`.

## Helpful NullPointerException messages

Since Java 14 the JVM can say exactly which reference was null (JEP 358). Java 14 needed the option
`-XX:+ShowCodeDetailsInExceptionMessages`; in Java 15 "The default of the flag ShowCodeDetailsInExceptionMessages was
changed to 'true'". Line 4 of the worked example shows a message naming the method whose return value was null.
Treat the message as a debugging aid; the fix is to make sure the value cannot be null, not to catch the exception.

## What not to catch

- **`Error` and its subclasses.** The Javadoc says an `Error` "indicates serious problems that a reasonable
  application should not try to catch". After an `OutOfMemoryError` or `StackOverflowError`, the program's state
  can't be trusted.
- **`Exception` or `Throwable` deep inside your code.** A broad catch also catches bugs such as
  `NullPointerException` and hides them. Catch the specific types you can handle. A single broad handler at the very
  top (a request handler or `main`) that logs and reports is the exception to this rule.
- **`NullPointerException`, `ArrayIndexOutOfBoundsException` and similar.** They point at bugs; fix the code.
- **An exception you can't do anything about.** Let it pass to a caller that can.

## Common mistakes

- An empty `catch` block, which silently loses the failure.
- Wrapping an exception without passing it as the cause.
- Logging an exception and then rethrowing it, so every layer logs the same failure again.
- Using exceptions for ordinary control flow, such as ending a loop.
- Returning from `finally`.
- Closing resources by hand in `finally` instead of using try-with-resources.

## Worked example

`Exceptions.java` imports learner progress lines, reports each bad line with its cause, shows try-with-resources and
`finally` order, and prints a helpful `NullPointerException` message. `Progress` and `Learner` are records: compact
data classes, with their own lesson later.

```java
import java.util.ArrayList;
import java.util.List;

public class Exceptions {
    // A checked exception for a failure the caller can handle: a bad line in an import file.
    static class ImportException extends Exception {
        private static final long serialVersionUID = 1L;
        private final int lineNumber;

        ImportException(int lineNumber, String message, Throwable cause) {
            super("line " + lineNumber + ": " + message, cause);   // keep the cause: it explains why
            this.lineNumber = lineNumber;
        }

        int lineNumber() { return lineNumber; }
    }

    record Progress(String learner, int percent) {
        Progress {
            // An unchecked exception for a broken rule: callers should never pass this.
            if (percent < 0 || percent > 100) throw new IllegalArgumentException("percent must be 0 to 100, was " + percent);
        }
    }

    // Parses "learner,percent". Low-level failures are wrapped with the line number and kept as the cause.
    static Progress parse(int lineNumber, String line) throws ImportException {
        String[] parts = line.split(",");
        if (parts.length != 2) throw new ImportException(lineNumber, "expected 2 fields, got " + parts.length, null);
        try {
            return new Progress(parts[0].strip(), Integer.parseInt(parts[1].strip()));
        } catch (IllegalArgumentException e) {   // also catches NumberFormatException, a subclass
            throw new ImportException(lineNumber, "bad value", e);
        }
    }

    // A resource that reports when it opens and closes, and can fail on close.
    static class Source implements AutoCloseable {
        private final String name;
        private final boolean failOnClose;
        static final List<String> LOG = new ArrayList<>();

        Source(String name, boolean failOnClose) {
            this.name = name;
            this.failOnClose = failOnClose;
            LOG.add("open " + name);
        }

        @Override
        public void close() {
            LOG.add("close " + name);
            if (failOnClose) throw new IllegalStateException("could not close " + name);
        }
    }

    record Learner(String name, String email) {}

    static int finallyRuns() {
        try {
            return 1;
        } finally {
            Source.LOG.add("finally runs before the method returns");
        }
    }

    public static void main(String[] args) {
        List<String> lines = List.of("asha, 80", "ravi,eighty", "meera,140", "kiran", "dev,100");
        List<Progress> imported = new ArrayList<>();
        List<String> errors = new ArrayList<>();
        for (int i = 0; i < lines.size(); i++) {
            try {
                imported.add(parse(i + 1, lines.get(i)));
            } catch (ImportException e) {
                Throwable cause = e.getCause();
                errors.add(e.getMessage() + (cause == null ? "" : " (cause: " + cause.getClass().getSimpleName() + ": " + cause.getMessage() + ")"));
            }
        }
        System.out.println("1 imported " + imported);
        errors.forEach(err -> System.out.println("  " + err));

        try (Source file = new Source("file", false); Source db = new Source("db", true)) {
            Source.LOG.add("work with " + file.name + " and " + db.name);
            throw new IllegalStateException("import failed");
        } catch (IllegalStateException e) {
            Source.LOG.add("caught: " + e.getMessage());
            for (Throwable s : e.getSuppressed()) Source.LOG.add("suppressed: " + s.getMessage());
        }
        System.out.println("2 " + String.join(" -> ", Source.LOG));

        Source.LOG.clear();
        int value = finallyRuns();
        System.out.println("3 returned " + value + " after: " + Source.LOG);

        Learner noEmail = new Learner("Asha", null);
        try {
            System.out.println(noEmail.email().strip());
        } catch (NullPointerException e) {
            System.out.println("4 " + e.getMessage());
        }
    }
}
```

Output on JDK 25 (the same on JDK 21):

```text
1 imported [Progress[learner=asha, percent=80], Progress[learner=dev, percent=100]]
  line 2: bad value (cause: NumberFormatException: For input string: "eighty")
  line 3: bad value (cause: IllegalArgumentException: percent must be 0 to 100, was 140)
  line 4: expected 2 fields, got 1
2 open file -> open db -> work with file and db -> close db -> close file -> caught: import failed -> suppressed: could not close db
3 returned 1 after: [finally runs before the method returns]
4 Cannot invoke "String.strip()" because the return value of "Exceptions$Learner.email()" is null
```

What to notice:

- **Line 1:** two lines import. Each bad line is reported and the loop carries on. Line 2's `NumberFormatException`
  and line 3's `IllegalArgumentException` are kept as causes, so the report says why the value was bad.
- **Line 2:** `file` opens before `db`, and `db` closes before `file`. The body's `import failed` is the exception
  caught; `could not close db` is attached to it as suppressed.
- **Line 3:** `finally` ran before the method returned its value.
- **Line 4:** the message names `Exceptions$Learner.email()` as the method that returned null.

## Practice and self-review

1. Change `parse` so line 4 (`kiran`) throws `IllegalArgumentException` instead. Which loop would then stop early,
   and why?
2. Make `file` fail on close too. What does `getSuppressed()` contain now?
3. Rewrite the try-with-resources as `try`/`finally` by hand. Which exception reaches the `catch`?
4. The Practice room exercise for this lesson asks you to load a settings file with clear, line-numbered errors.

Self-review: can you explain, without the code, why a `return` in `finally` is dangerous?

## References

- [JLS 25, chapter 11: 11.1.1 kinds of exceptions, 11.2 compile-time checking of exceptions](https://docs.oracle.com/javase/specs/jls/se25/html/jls-11.html)
- [JLS 25, chapter 14: 14.20 try, 14.20.2 try-finally, 14.20.3 try-with-resources](https://docs.oracle.com/javase/specs/jls/se25/html/jls-14.html)
- [JLS 25, chapter 8: 8.4.8.3 requirements in overriding, including throws clauses](https://docs.oracle.com/javase/specs/jls/se25/html/jls-8.html)
- [The Java Tutorials: Unchecked Exceptions, the controversy](https://docs.oracle.com/javase/tutorial/essential/exceptions/runtime.html)
- [Java SE 7 guide: the try-with-resources statement](https://docs.oracle.com/javase/7/docs/technotes/guides/language/try-with-resources.html)
- [Java SE 7 guide: catching multiple exception types](https://docs.oracle.com/javase/7/docs/technotes/guides/language/catch-multiple.html)
- [What's New in JDK 9: JEP 213, effectively final variables as resources](https://docs.oracle.com/javase/9/whatsnew/toc.htm)
- [Throwable (JDK 25 API): causes, chaining and suppressed exceptions](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Throwable.html)
- [Error (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Error.html)
- [RuntimeException (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/RuntimeException.html)
- [AutoCloseable (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/AutoCloseable.html)
- [JDK 14 release notes: detailed messages in NullPointerExceptions](https://www.oracle.com/java/technologies/javase/14-relnote-issues.html)
- [JDK 15 release notes: ShowCodeDetailsInExceptionMessages enabled by default](https://www.oracle.com/java/technologies/javase/15-relnote-issues.html)
