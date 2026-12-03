**Baseline:** Java 21 (Eclipse Temurin or any OpenJDK build). **Prerequisites:** You can use a terminal and a text editor. No Java experience is needed.

## What you will learn
You will install a Java 21 JDK, check its tools, and run a small program two ways: straight from source, and compiled to bytecode first.

## The JDK, the compiler and the JVM
The JDK (Java Development Kit) holds the tools you build with. `javac` is the compiler, and `java` is the launcher that starts the JVM. The compiler turns `.java` source into `.class` files of bytecode. The JVM loads that bytecode and runs it, compiling hot code to machine code as it goes. That is why one `.class` file runs on Linux, macOS and Windows.

Install a JDK 21 build such as Eclipse Temurin. Java 21 is a long-term support (LTS) release. Check both tools:

```bash
java -version
javac -version
```

Both should report 21. If not, another JDK comes first on your `PATH`. Fix `PATH` and `JAVA_HOME` now, because build tools read them too.

## Static types and the main method
Java is statically typed. The compiler checks every variable's type before the program runs, so many mistakes fail at compile time instead of in production. `var` infers a local variable's type, but that type is still fixed.

A program starts at `public static void main(String[] args)` inside a class. Java 21 also has a shorter `void main()` form, but only as a preview feature behind `--enable-preview`, so this course uses the standard form. (That shorter form became standard in Java 25.)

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
Runtime: Java 21
```

Now compile first and run the class, as build tools do:

```bash
javac --release 21 Hello.java
java Hello
```

`--release 21` checks your code against the Java 21 API, even on a newer JDK.

## Practice and self-review
- Remove the `(double)` cast and run again. Why does the average become `82.0`?
- Change `int total = 0;` to `String total = 0;`. Did the error appear before or after the program started?
- After `javac`, which file does the JVM load?
- Explain the difference between the JDK and the JVM in two sentences.

## References
- [Getting started with Java](https://dev.java/learn/getting-started/)
- [The java launcher](https://docs.oracle.com/en/java/javase/21/docs/specs/man/java.html)
