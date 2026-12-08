**Baseline:** Java 25 (Eclipse Temurin or any OpenJDK build); everything here also works on Java 21. **Prerequisites:** You can use a terminal and a text editor. No Java experience is needed.

## What you will learn
You will install a Java 25 JDK, check its tools, and run a small program two ways: straight from source, and compiled to bytecode first.

## The JDK, the compiler and the JVM
The JDK (Java Development Kit) holds the tools you build with. `javac` is the compiler, and `java` is the launcher that starts the JVM. The compiler turns `.java` source into `.class` files of bytecode. The JVM loads that bytecode and runs it, compiling hot code to machine code as it goes. That is why one `.class` file runs on Linux, macOS and Windows.

Install a JDK 25 build such as Eclipse Temurin. Java 25 is the current long-term support (LTS) release; Java 21 is the one before it, and many teams still run it. Check both tools:

```bash
java -version
javac -version
```

Both should report 25. If not, another JDK comes first on your `PATH`. Fix `PATH` and `JAVA_HOME` now, because build tools read them too.

## Static types and the main method
Java is statically typed. The compiler checks every variable's type before the program runs, so many mistakes fail at compile time instead of in production. `var` infers a local variable's type, but that type is still fixed.

A program starts at `public static void main(String[] args)` inside a class. Since Java 25 a small program can also use a shorter `void main()` with no class around it (compact source files and instance main methods, JEP 512; a preview feature in Java 21 to 24). This lesson uses the standard form first, because it is what you will read in existing code and what Java 21 accepts without preview flags.

## Worked example
Save as `Hello.java`:

```java
public class Hello {
    public static void main(String[] args) {
        String name = args.length > 0 ? args[0] : "Java";
        int[] scores = {72, 85, 91};
        int total = 0;
        for (int score : scores) {
            total += score;
        }
        double average = (double) total / scores.length;
        System.out.printf("Hello, %s%n", name);
        System.out.printf("Average score: %.1f%n", average);
        System.out.println("Runtime: Java " + Runtime.version().feature());
    }
}
```

The launcher can compile one source file in memory and run it:

```bash
java Hello.java Asha
```

Expected output (the last line shows your JDK's release):

```text
Hello, Asha
Average score: 82.7
Runtime: Java 25
```

On a JDK 21 the last line says `Runtime: Java 21`; the rest is the same.

Now compile first and run the class, as build tools do:

```bash
javac --release 25 Hello.java
java Hello
```

`--release 25` checks your code against the Java 25 API. On a newer JDK, `--release 21` would check it against the Java 21 API instead, so you can build for an older runtime.

## Practice and self-review
- Remove the `(double)` cast and run again. Why does the average become `82.0`?
- Change `int total = 0;` to `String total = 0;`. Did the error appear before or after the program started?
- After `javac`, which file does the JVM load?
- Explain the difference between the JDK and the JVM in two sentences.

## References
- [Getting started with Java](https://dev.java/learn/getting-started/)
- [The java launcher (JDK 25)](https://docs.oracle.com/en/java/javase/25/docs/specs/man/java.html)
- [The javac compiler and --release (JDK 25)](https://docs.oracle.com/en/java/javase/25/docs/specs/man/javac.html)
- [JEP 512: Compact Source Files and Instance Main Methods](https://openjdk.org/jeps/512)
