**Baseline:** Java 25, the current long-term support (LTS) release, from Eclipse Temurin or any other OpenJDK build.
Where Java 21 behaves differently, the lesson says so. **Prerequisites:** you can use a terminal and a text editor. No
Java experience is needed.

## What you will learn

- What the JDK, `javac` and the JVM each do, and how to check that your JDK 25 is the one your terminal finds.
- How to try Java one line at a time in `jshell`.
- How to write a first program as a compact source file with an instance `main` method (final in Java 25,
  JEP 512), and how it relates to the classic `public static void main`.
- How to run a program straight from source, including programs split over several files (since Java 22,
  JEP 458), and how to compile first with `javac --release`.

Where this shows up: every Java job starts with a working JDK on the `PATH`, and build tools, IDEs and containers all
read the same `JAVA_HOME`. Interviewers ask the JDK-versus-JVM question in early screening rounds.

## The JDK, the compiler and the JVM

The JDK (Java Development Kit) holds the tools you build with. `javac` is the compiler and `java` is the launcher that
starts the JVM (Java Virtual Machine). The compiler turns `.java` source into `.class` files of bytecode. The JVM
loads that bytecode and runs it, compiling frequently run code to machine code as it goes. That is why one `.class`
file runs on Linux, macOS and Windows.

```mermaid
flowchart LR
    accTitle: From source code to a running program
    accDescr: Welcome.java goes to javac, which writes Welcome.class bytecode; the java launcher starts the JVM, which loads the bytecode and runs it. In source-file mode, java Welcome.java compiles the source in memory and runs it without writing class files.
    S["Welcome.java (source)"] -->|"javac"| C["Welcome.class (bytecode)"]
    C -->|"java Welcome"| J["JVM: loads, verifies, runs, JIT-compiles hot code"]
    S -->|"java Welcome.java (compiled in memory)"| J
```

Install a JDK 25 build, such as Eclipse Temurin, then check both tools:

```bash
java -version
javac -version
```

Both should report 25. If either reports another version, a different JDK comes first on your `PATH`. Fix `PATH` and
set `JAVA_HOME` to the JDK 25 folder now, because Maven, Gradle and IDEs read them too.

## Try code in jshell

`jshell` (included since JDK 9) evaluates declarations, statements and expressions as you type them: a
read-eval-print loop. It is the fastest way to check what an expression does. A session looks like this (`jshell>` is
the prompt; the lines after it are what JShell prints back):

```text
jshell> int done = 3;
done ==> 3

jshell> int total = 12;
total ==> 12

jshell> 100 * done / total
$3 ==> 25

jshell> 100 * done / 0
|  Exception java.lang.ArithmeticException: / by zero
|        at (#4:1)

jshell> /exit
|  Goodbye
```

Each expression without a name gets a scratch variable such as `$3`, which you can use in later lines. `/exit` ends
the session.

## Your first program: a compact source file

Since Java 25, a small program does not need a class around it. A **compact source file** holds methods and fields
at the top level, and a `main` method that is an ordinary instance method (JEP 512, final in Java 25; previewed in
Java 21 to 24 as JEPs 445, 463, 477 and 495).

```java
void main() {
    IO.println("Hello, Learn!");
}
```

Three rules make this work:

- **An implicit class.** The compiler wraps the top-level members in a class and names it after the file, so
  `Welcome.java` compiles to `Welcome.class`.
- **Automatic imports.** A compact source file imports every public class and interface of the packages that the
  `java.base` module exports, as if it began with `import module java.base;` (JLS 25, 7.3). So `List`, `Map` and
  `LocalDate` need no imports. Module import declarations themselves are final in Java 25 too (JEP 511).
- **`java.lang.IO`** (new in Java 25) has static methods `println`, `print` and `readln` for simple console
  input and output. Every source file can use it, because `java.lang` is always imported.

**Which `main` runs?** The JLS (12.1.4) accepts a `main` method that is `static` or an instance method, returns
`void`, is not `private`, and takes either a `String[]` or no parameters. If there is one with a `String[]`
parameter, it is invoked; otherwise the one with no parameters is. For an instance `main`, the launcher first creates
an object of the class with its no-argument constructor.

**The classic form.** Existing code, frameworks and Java 21 projects use the form you will read every day:

```java
public class Hello {
    public static void main(String[] args) {
        String name = args.length > 0 ? args[0] : "learner";
        System.out.println("Hello, " + name + "!");
    }
}
```

Use a compact source file for small programs, scripts and learning. Move to a named class in a package when the
program grows, has several classes, or other code needs to refer to it by name.

## Running from source, and compiling first

**Source-file mode.** `java Hello.java Asha` compiles the file in memory and runs it, passing `Asha` as an argument.
No `.class` file is written. The launcher has run single files this way since JDK 11 (JEP 330).

**Several files.** Since Java 22 (JEP 458), source-file mode works out the root of a source tree from the launched
file's location and package (for a file with no package, its own folder), and compiles the other files in that tree
that the program needs. With `Main.java` using a record declared in
`Progress.java` next to it:

```text
$ java Main.java
Asha has finished 3 of 12 lessons (25%)
```

On JDK 21 the same command fails with `error: cannot find symbol ... class Progress`, because Java 21's launcher
compiles only the one file.

**Compile first.** Build tools compile to class files and then run them:

```bash
javac --release 25 Hello.java
java Hello Asha
```

`--release 25` compiles against the Java 25 language and API. On a JDK 25, `--release 21` checks your code against
Java 21 instead, so the class files also run on a Java 21 runtime.

## Common mistakes

- An old JDK first on the `PATH`: `java -version` says 17 or 21 while you expect 25. Check both `java` and `javac`.
- Running a compact source file on Java 21. It fails with "unnamed classes are a preview feature and are disabled by
  default". Even with `--enable-preview`, Java 21's preview had no automatic imports and no `IO` class, so `List`
  and `IO` are not found.
- Expecting `java Hello.java` to leave a `Hello.class` behind. Source-file mode compiles in memory.
- Naming the file differently from its public class: `public class Hello` must live in `Hello.java`.
- Integer division: `7 / 2` is `3`. Make one side a `double` when you want the fraction.

## Worked example

Save this as `Welcome.java`. It is a compact source file: a record, a helper method and an instance `main`, with no
class declaration and no imports.

```java
// Welcome.java: a compact source file (final in Java 25, JEP 512). No class declaration and no imports:
// the compiler wraps these members in a class named after the file, and imports everything java.base exports.

record Lesson(String title, int minutes) {}

int totalMinutes(List<Lesson> lessons) {
    int total = 0;
    for (Lesson lesson : lessons) {
        total += lesson.minutes();
    }
    return total;
}

void main(String[] args) {
    String name = args.length > 0 ? args[0] : "learner";
    List<Lesson> week = List.of(new Lesson("Setup", 25), new Lesson("Types", 40), new Lesson("Control flow", 35));
    int total = totalMinutes(week);
    double average = (double) total / week.size();
    IO.println("Welcome, " + name + "!");
    IO.println("This week: " + week.size() + " lessons, " + total + " minutes");
    IO.println("Average per lesson: " + String.format("%.1f", average) + " minutes");
    IO.println("Running on Java " + Runtime.version().feature());
}
```

Run it from source with `java Welcome.java Asha`:

```text
Welcome, Asha!
This week: 3 lessons, 100 minutes
Average per lesson: 33.3 minutes
Running on Java 25
```

Compiling first with `javac --release 25 Welcome.java` writes two class files, `Welcome.class` (the implicit class)
and `Welcome$Lesson.class` (the record, a member of that class), and `java Welcome Asha` prints the same four lines.
On JDK 21 the file does not compile, as described in Common mistakes.

## Practice and self-review

1. Remove the `(double)` cast and run again. Why does the average become `33.0`?
2. Change `void main(String[] args)` to `void main()`. What happens to the name, and why does the program still
   start?
3. Rewrite `Welcome.java` in the classic form: a `public class Welcome` with `public static void main`. What do you
   have to add that the compact file did not need?
4. In `jshell`, find out what `Integer.MAX_VALUE + 1` evaluates to.
5. The Practice room exercise for this lesson asks you to turn a compact source file into a two-file program run from
   source.

Self-review: can you explain the difference between the JDK and the JVM in two sentences, and say what
`java Welcome.java` does that `java Welcome` does not?

## References

- [JLS 25, 7.3: Compilation Units (compact compilation units import java.base)](https://docs.oracle.com/javase/specs/jls/se25/html/jls-7.html#jls-7.3)
- [JLS 25, 12.1.4: Invoke a main method](https://docs.oracle.com/javase/specs/jls/se25/html/jls-12.html#jls-12.1.4)
- [Java language changes by release (JDK 25): JEP 512, JEP 511 and their previews](https://docs.oracle.com/en/java/javase/25/language/java-language-changes-release.html)
- [IO (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/IO.html)
- [The java command (JDK 25): source-file mode](https://docs.oracle.com/en/java/javase/25/docs/specs/man/java.html)
- [The java command (JDK 22): multi-file source-code programs, JEP 458](https://docs.oracle.com/en/java/javase/22/docs/specs/man/java.html)
- [The java command (JDK 21): single-file source-code programs, JEP 330](https://docs.oracle.com/en/java/javase/21/docs/specs/man/java.html)
- [The javac command (JDK 25): --release](https://docs.oracle.com/en/java/javase/25/docs/specs/man/javac.html)
- [The jshell command (JDK 25)](https://docs.oracle.com/en/java/javase/25/docs/specs/man/jshell.html)
- [Introduction to JShell (JDK 9)](https://docs.oracle.com/javase/9/jshell/introduction-jshell.htm)
- [JEP 512: Compact Source Files and Instance Main Methods](https://openjdk.org/jeps/512)
- [JEP 458: Launch Multi-File Source-Code Programs](https://openjdk.org/jeps/458)
