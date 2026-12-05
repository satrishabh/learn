**Baseline:** Java 22 (March 2024) to Java 25 LTS (16 September 2025). The example needs **JDK 25** and uses only final features, no `--enable-preview`. Statuses checked on openjdk.org in December 2026. **Prerequisites:** the previous lesson.

Java 25 is the newest LTS, so it's the newest material an interviewer can reasonably expect. Most of its headline language features had been previews since Java 21 or 22. The most useful thing you can do in an answer is say which release made each one final.

## What became final, and when

| Feature | Previews | Final | Final JEP |
|---|---|---|---|
| Foreign Function and Memory API | 19 to 21 | **22** | 454 |
| Unnamed variables and patterns (`_`) | 21 | **22** | 456 |
| Launch multi-file source programs | (not a preview) | **22** | 458 |
| Markdown documentation comments (`///`) | (not a preview) | **23** | 467 |
| Stream gatherers | 22, 23 | **24** | 485 |
| Class-File API | 22, 23 | **24** | 484 |
| Virtual threads no longer pinned by `synchronized` | (not a preview) | **24** | 491 |
| Scoped values | incubator 20, previews 21 to 24 | **25** | 506 |
| Module import declarations | 23, 24 | **25** | 511 |
| Compact source files and instance main methods | 21 to 24 | **25** | 512 |
| Flexible constructor bodies | 22 to 24 | **25** | 513 |
| Compact object headers | experimental in 24 (JEP 450) | **25** (product, off by default) | 519 |

**Still not final in 25:** structured concurrency (fifth preview, JEP 505), primitive types in patterns (JEP 507), stable values (JEP 502), PEM encodings (JEP 470) and the Vector API (tenth incubator, JEP 508). Structured concurrency and primitive types in patterns were still previews in 26 and 27 too.

**JVM and removals:** G1 region pinning for JNI critical regions (22, JEP 423); generational ZGC by default (23, JEP 474) and the non-generational mode removed (24, JEP 490); the Security Manager permanently disabled (24, JEP 486); warnings for `sun.misc.Unsafe` memory access (24, JEP 498) and for JNI (24, JEP 472); the 32-bit x86 port removed (25, JEP 503).

## Project Leyden: the AOT cache

Java 24's JEP 483 added an **ahead-of-time cache**: a training run records which classes the application loads and links, and later runs start with them already loaded. Java 25 made it easier and better:

```text
# Java 24: three steps
java -XX:AOTMode=record -XX:AOTConfiguration=app.aotconf -cp app.jar com.example.App
java -XX:AOTMode=create -XX:AOTConfiguration=app.aotconf -XX:AOTCache=app.aot -cp app.jar
java -XX:AOTCache=app.aot -cp app.jar com.example.App
# Java 25 (JEP 514): train and create in one step, then run as before
java -XX:AOTCacheOutput=app.aot -cp app.jar com.example.App
```

JEP 515 (25) also stores **method profiles** from the training run, so the JIT can compile hot code sooner. Every run must use the same JDK release, operating system and CPU architecture, and a consistent class path made of JAR files. This is a start-up and warm-up feature, not a different language: no code changes are needed.

## Starter questions

**Q: What are compact source files and instance main methods?**
Since Java 25 (JEP 512), a source file can contain just methods and fields, such as `void main() { IO.println("Hi"); }`, and the compiler wraps them in an implicit final class. `main` no longer needs to be `public`, `static` or take `String[]`. A compact source file automatically imports every package that `java.base` exports, and `IO` lives in `java.lang`. It's an on-ramp for beginners and small scripts, not a new kind of program.

**Q: What is `_` for?**
An unnamed variable or pattern (Java 22, JEP 456): a variable you must declare but won't use, such as a catch parameter, a loop variable, a lambda parameter, or a record component you don't care about in `case Circle(Point c, _)`. It documents intent, and the compiler stops you reading it.

**Q: What is a stream gatherer?**
A custom intermediate operation (Java 24, JEP 485), applied with `stream.gather(...)`, the way `collect` applies a custom terminal operation. `Gatherers` provides `windowFixed`, `windowSliding`, `fold`, `scan` and `mapConcurrent`.

**Q: What does `import module java.base;` do?**
It imports, on demand, all public top-level types in every package the module exports (Java 25, JEP 511). For `java.base` in JDK 25, that is 58 packages in one line (54 in JDK 21, before the Class-File API's four `java.lang.classfile` packages). If two imported modules export the same simple name, such as `List` from `java.base` and `java.desktop`, using it is ambiguous, and an ordinary import settles it: both `import java.util.List;` and `import java.util.*;` win over module imports.

## Beginner questions

**Q: What can a constructor do before `super(...)` now?**
Since Java 25 (JEP 513), statements may come before `super(...)` or `this(...)`, as long as they don't use the object under construction. Typical uses are validating arguments before an expensive superclass constructor runs, and assigning this class's own fields, which makes them safe to read from methods the superclass constructor calls.

**Q: What is a scoped value, and how is it different from a `ThreadLocal`?**
A `ScopedValue` (Java 25, JEP 506) is bound to a value for the duration of a call: `ScopedValue.where(USER, alice).run(() -> handle())`. Code called inside reads it with `USER.get()`, and the binding disappears when `run` returns. Unlike a `ThreadLocal`, it can't be changed with `set`, it can't leak past the call, and child threads created with `StructuredTaskScope` inherit it without copying.

**Q: What does the FFM API replace?**
JNI for calling native libraries, and `ByteBuffer` or `sun.misc.Unsafe` for off-heap memory (Java 22, JEP 454). An `Arena` controls when memory is freed, `MemorySegment` gives bounds-checked access, and `Linker` creates method handles for C functions from a `FunctionDescriptor`. Calling native code is a **restricted** operation that prints a warning unless you pass `--enable-native-access`.

## Intermediate questions

**Q: Why did scoped values take five releases, and why does structured concurrency still preview?**
Scoped values changed shape during previews; for example, the final API no longer accepts `null` in `orElse`. Structured concurrency's `StructuredTaskScope` API was redesigned during its previews and was still a preview in 25, 26 and 27. The lesson for interviews: describe a preview as a preview, and don't build production code on it.

**Q: Give a real use for `Gatherers.windowSliding` and for `mapConcurrent`.**
`windowSliding(3)` over daily prices gives the three-day windows for a moving average. `mapConcurrent(10, this::fetch)` calls a slow service for each element with at most ten calls in flight, on virtual threads, and keeps the stream's order. Before gatherers, both needed a collect-then-restream or an external executor.

**Q: What did compact object headers change, and should you turn them on?**
They shrink the object header on 64-bit platforms from 96 to 128 bits down to 64 bits (JEP 450), which reduces heap use for programs with many small objects. In 25 they became a product feature (JEP 519), enabled with `-XX:+UseCompactObjectHeaders`, no longer needing the experimental unlock. They're not the default in 25; JEP 534 makes them the default in 27. Turn them on in a load test, compare heap and GC behaviour, then decide.

**Q: Why use the Class-File API instead of ASM?**
The JDK must handle the newest class-file format on the day it ships, but JEP 484 points out that the ASM version for JDK N can't be finalised until JDK N is, and the JDK itself bundled a copy of ASM for tools such as `jar` and `jlink`. `java.lang.classfile` (Java 24, JEP 484) always matches its JDK, so JDK tools and frameworks that generate or inspect bytecode no longer lag a release behind.

## Final-round questions

**Q: You're moving a service from 21 to 25. Which 22 to 25 changes help without code changes, and which need work?**
Free: no `synchronized` pinning for virtual threads (24), generational ZGC by default if you use ZGC (23), the AOT cache for start-up if you add a training run, and compact object headers behind a flag. Work: any code or test that enables the Security Manager fails at start-up (24); libraries using `Unsafe` memory access or JNI now print warnings, which you should fix rather than silence; and 32-bit x86 builds are gone (25).

**Q: Replace a `ThreadLocal<RequestContext>` in a web framework with a scoped value. What changes in the design?**
The context becomes immutable and is bound once at the request entry point with `where(...).run(...)`. Code that called `set` midway must instead rebind for a nested scope. Work forked through `StructuredTaskScope` sees the binding automatically, but work handed to a plain executor doesn't, so those hand-offs must pass the context explicitly. The benefits are no leaks between pooled requests and cheap inheritance across many virtual threads.

**Q: An interviewer asks whether string templates are in Java 25. What do you say?**
No. They were previews in 21 and 22 (JEPs 430 and 459). JEP 465 proposed making them final in 23 with no further changes, but it was withdrawn and the feature was removed from JDK 23, so no release after 22 has them, not even as a preview. Use `formatted`, `String.format` or a `MessageFormat`, and never build SQL by string concatenation anyway.

## Worked example

Save as `Java25Features.java`. It needs JDK 25, and uses only features that are final in 25.

```java
import module java.base;                        // JEP 511 (25): every package java.base exports

public class Java25Features {
    static final ScopedValue<String> REQUEST_ID = ScopedValue.newInstance();   // JEP 506 (25)

    static class Account {
        final String id;
        Account(String id) { this.id = id; }
    }

    static class SavingsAccount extends Account {
        final int ratePercent;
        SavingsAccount(String id, int ratePercent) {
            if (ratePercent < 0) throw new IllegalArgumentException("negative rate");  // JEP 513 (25):
            this.ratePercent = ratePercent;      // statements, even field assignments, before super(...)
            super(id);
        }
    }

    static String handle() {
        return "handled " + REQUEST_ID.get() + " in " + Thread.currentThread().getName();
    }

    void main() {                                // JEP 512 (25): an instance main method, no String[]
        System.out.println(Stream.of(1, 2, 3, 4, 5).gather(Gatherers.windowFixed(2)).toList());  // JEP 485 (24)
        System.out.println(Stream.of(1, 2, 3, 4).gather(Gatherers.windowSliding(3)).toList());
        System.out.println(Stream.of(1, 2, 3, 4).gather(Gatherers.scan(() -> 0, Integer::sum)).toList());
        System.out.println(Stream.of("a", "b", "c").gather(Gatherers.fold(() -> "", String::concat)).toList());

        int handled = 0;
        for (var _ : List.of("x", "y", "z")) handled++;                      // JEP 456 (22): unnamed variable
        Map<String, Integer> counts = new TreeMap<>();
        for (String word : List.of("go", "java", "go")) counts.merge(word, 1, (old, _) -> old + 1);
        System.out.println(handled + " " + counts);

        System.out.println(ScopedValue.where(REQUEST_ID, "req-42").call(Java25Features::handle));
        System.out.println("bound after call: " + REQUEST_ID.isBound());

        try {
            new SavingsAccount("acc-1", -1);
        } catch (IllegalArgumentException e) {
            System.out.println("rejected before super(): " + e.getMessage());
        }
        System.out.println(new SavingsAccount("acc-2", 4).ratePercent);

        try (Arena arena = Arena.ofConfined()) {                             // JEP 454 (22): off-heap memory
            MemorySegment ints = arena.allocate(ValueLayout.JAVA_INT, 4);
            for (int i = 0; i < 4; i++) ints.setAtIndex(ValueLayout.JAVA_INT, i, i * i);
            System.out.println(ints.byteSize() + " bytes, last = " + ints.getAtIndex(ValueLayout.JAVA_INT, 3));
        }                                                                    // freed here, deterministically

        try (InputStream in = Java25Features.class.getResourceAsStream("Java25Features$Account.class")) {
            ClassModel model = ClassFile.of().parse(in.readAllBytes());     // JEP 484 (24): java.lang.classfile
            System.out.println(model.thisClass().asInternalName() + " fields "
                    + model.fields().stream().map(f -> f.fieldName().stringValue()).toList());
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
```

Run `javac Java25Features.java` and `java Java25Features` with JDK 25 (or `java Java25Features.java`). Expected output:

```text
[[1, 2], [3, 4], [5]]
[[1, 2, 3], [2, 3, 4]]
[1, 3, 6, 10]
[abc]
3 {go=2, java=1}
handled req-42 in main
bound after call: false
rejected before super(): negative rate
4
16 bytes, last = 9
Java25Features$Account fields [id]
```

The launcher found `void main()`, created the object with its default constructor and called `main` on it. The off-heap memory uses only unrestricted FFM methods, so there is no native-access warning; a `Linker` downcall would print one without `--enable-native-access=ALL-UNNAMED`.

## Practise it

**Practice:** Write a gatherer with `Gatherer.ofSequential` that drops consecutive duplicates (`[1, 1, 2, 2, 1]` becomes `[1, 2, 1]`), and test it. Then explain, in one minute, which Java 25 features you would use in production code now, which are only for scripts and teaching, and which are still previews.

## References
- [JDK 25 project page and JEP list (OpenJDK)](https://openjdk.org/projects/jdk/25/)
- [JEP 485: Stream Gatherers](https://openjdk.org/jeps/485)
- [JEP 506: Scoped Values](https://openjdk.org/jeps/506)
- [JEP 512: Compact Source Files and Instance Main Methods](https://openjdk.org/jeps/512)
- [JEP 514: Ahead-of-Time Command-Line Ergonomics](https://openjdk.org/jeps/514)
