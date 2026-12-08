**Baseline:** Java 21 on HotSpot, with JDK 24 and 25 additions called out. **Prerequisites:** Java basics,
collections, exceptions, and "Threads, lifecycle and the Java Memory Model" in the Java Concurrency topic.

## What you will learn
- Follow a class from `.class` file to running code: loading, linking, initialization.
- Explain class loaders, delegation, and why a class's identity includes its loader.
- Map each JVM memory area to the error you see when it runs out.
- Describe how the interpreter and the JIT compilers share the work, and what deoptimization means.
- Use `javap` and `jcmd` to check these things on a real program.

## From class file to running code
`javac` turns source into class files: bytecode for a stack machine, plus a constant pool of names. The JVM then
takes each class through three steps (JVM Specification, chapter 5):

1. **Loading:** a class loader finds the bytes and defines the class.
2. **Linking:** *verification* checks the bytecode is type-safe, *preparation* allocates static fields with
   default values, and *resolution* turns symbolic references into direct ones (lazily, on first use, in HotSpot).
3. **Initialization:** static initializers and static field assignments run, once, on the class's first *active
   use*: `new`, calling a static method, reading or writing a static field that is not a constant, reflection,
   initializing a subclass, or being the main class.

Mentioning a class is not an active use. `Config.class` does not initialize `Config`, and a `static final` field
with a constant value (a primitive or `String` literal) is copied into the calling class by `javac`, so reading it
does not even need `Config` at run time. Changing such a constant without recompiling its users leaves them with
the old value.

## Class loaders
Since Java 9 there are three built-in loaders: the **bootstrap** loader (the core `java.base` classes; shown as
`null` in Java), the **platform** loader (other Java SE and JDK modules, such as `java.sql`) and the **application**
or system loader (your class path and module path). Each asks its parent first (*delegation*), so your class path
cannot replace `java.lang.String`.

A class is identified by its name *and* the loader that defined it. Two loaders that each load `com.example.Plugin`
create two different classes, and casting between them fails with a `ClassCastException` that names the same
class twice. Application servers and plugin systems use this on purpose to isolate versions; it is also the source
of "it is the same class, why does the cast fail?" bugs.

## Memory areas and what runs out
| Area | Holds | Sized by | Error when exhausted |
|---|---|---|---|
| Heap | Objects and arrays | `-Xmx`, or `-XX:MaxRAMPercentage` (default 25% of the memory available from 512 MB up, a larger share below it; container limits included) | `OutOfMemoryError: Java heap space` |
| Thread stacks | One frame per call: local variables and an operand stack | `-Xss` per platform thread | `StackOverflowError` |
| Metaspace | Class metadata (native memory, since Java 8) | `-XX:MaxMetaspaceSize`, unlimited by default | `OutOfMemoryError: Metaspace` |
| Code cache | JIT-compiled machine code | `-XX:ReservedCodeCacheSize` (240 MB with tiered compilation) | Warning, and the JIT stops compiling |
| Direct buffers | `ByteBuffer.allocateDirect`, used by NIO and network libraries | `-XX:MaxDirectMemorySize` | `OutOfMemoryError: Direct buffer memory` |
| Threads themselves | OS thread structures | OS and container limits | `OutOfMemoryError: unable to create native thread` |

So a JVM process uses noticeably more memory than `-Xmx`: set container limits with room for metaspace, code
cache, thread stacks, direct buffers and the GC's own structures. Native Memory Tracking shows the split:
start with `-XX:NativeMemoryTracking=summary`, then run `jcmd <pid> VM.native_memory summary`.

A virtual thread's stack lives on the heap as stack-chunk objects while it is unmounted, which is why millions of
them fit. Object headers are 12 bytes on a typical 64-bit JVM with compressed class pointers; JDK 25 can shrink
them to 8 with `-XX:+UseCompactObjectHeaders` (JEP 519, off by default), which matters for heaps of small objects.

## Interpreter, JIT and deoptimization
HotSpot starts by interpreting bytecode and counts how often methods and loops run. With tiered compilation (the
default), hot code is compiled by C1, quickly and with profiling, and the hottest code is recompiled by C2 with
aggressive optimizations based on that profile: inlining, loop unrolling, and escape analysis, which can remove an
allocation entirely when an object never leaves a method. Optimizations rest on assumptions ("this call site has
only ever seen `ArrayList`"); when an assumption breaks, the JVM *deoptimizes* back to the interpreter and may
compile again later. This is why benchmarks need warm-up, and why a tool such as JMH beats a hand-written timing
loop. `-XX:+PrintCompilation` lists compilations as they happen.

Start-up and warm-up can be cut with an ahead-of-time cache (Project Leyden): JDK 24 added AOT class loading and
linking (JEP 483), and JDK 25 a one-step `-XX:AOTCacheOutput=app.aot` training run (JEP 514) and stored method
profiles (JEP 515). Later runs use `-XX:AOTCache=app.aot`.

## Worked example
Save as `JvmDemo.java` and run it with `java JvmDemo.java` (a JDK, not just a runtime: it uses `javac` and
`javap` through `ToolProvider`):

```java
import java.io.PrintWriter;
import java.io.StringWriter;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.spi.ToolProvider;

public class JvmDemo {
    static class Config {
        static final String NAME = "learn";          // a compile-time constant: copied into callers
        static { System.out.println("  (Config initialized)"); }
        static int port() { return 8080; }
    }

    static int depth;
    static void recurse() { depth++; recurse(); }

    public static void main(String[] args) throws Exception {
        // 1. A class is initialized on first active use, not when it is mentioned.
        System.out.println("constant: " + Config.NAME);
        System.out.println("class literal: " + Config.class.getSimpleName());
        System.out.println("port: " + Config.port());

        // 2. Three built-in class loaders; the bootstrap loader is shown as null.
        System.out.println("String loaded by: " + String.class.getClassLoader());
        System.out.println("java.sql.Connection loaded by: " + java.sql.Connection.class.getClassLoader().getName());
        System.out.println("system class loader: " + ClassLoader.getSystemClassLoader().getName());

        // 3. Each call takes a frame on the thread's stack; too many and the stack overflows.
        try {
            recurse();
        } catch (StackOverflowError e) {
            System.out.println("StackOverflowError after more than 1,000 frames: " + (depth > 1_000));
        }

        // 4. Compile a small class and disassemble it: count++ is four bytecode instructions.
        Path dir = Files.createTempDirectory("jvm-demo");
        Files.writeString(dir.resolve("Counter.java"), """
                class Counter {
                    int count;
                    void increment() { count++; }
                }
                """);
        run("javac", "-d", dir.toString(), dir.resolve("Counter.java").toString());
        String listing = run("javap", "-c", "-p", "-cp", dir.toString(), "Counter");
        String body = listing.substring(listing.indexOf("void increment()"));
        System.out.println("increment() bytecode:");
        body.lines().skip(2).takeWhile(l -> !l.isBlank() && !l.equals("}")).forEach(l -> System.out.println("  " + l.strip()));
    }

    static String run(String tool, String... args) {
        StringWriter out = new StringWriter();
        int status = ToolProvider.findFirst(tool).orElseThrow().run(new PrintWriter(out), new PrintWriter(out), args);
        if (status != 0) throw new IllegalStateException(tool + " failed: " + out);
        return out.toString();
    }
}
```

Expected output:

```text
constant: learn
class literal: Config
  (Config initialized)
port: 8080
String loaded by: null
java.sql.Connection loaded by: platform
system class loader: app
StackOverflowError after more than 1,000 frames: true
increment() bytecode:
  0: aload_0
  1: dup
  2: getfield      #7                  // Field count:I
  5: iconst_1
  6: iadd
  7: putfield      #7                  // Field count:I
  10: return
```

Reading the constant and the class literal did not initialize `Config`; the first static method call did, before
`port: 8080` could be printed. `String` comes from the bootstrap loader, `java.sql` from the platform loader.
The exact recursion depth depends on `-Xss` and on JIT compilation, so the program only checks that it is large.
The bytecode shows why `count++` is not atomic: `getfield` reads, `iadd` adds, `putfield` writes, and another
thread can run between them.

## Diagnostic lab
Use a disposable application with a retained collection, a deep recursive call, and repeated hot-method calls as separate scenarios. Inspect bytecode with `javap -c ClassName`. Before inspecting a running process, list it with `jcmd -l`, then replace PID below with its actual number:

```text
jcmd PID VM.flags
jcmd PID GC.heap_info
jcmd PID Compiler.codecache
jcmd PID VM.classloader_stats
```

## Practice and self-review
- Add `static int port = 8080;` (not `final`) to `Config` and read it before `Config.port()`. When is `Config`
  initialized now, and why?
- Run `java -Xss256k JvmDemo.java` and print `depth`. Run again with `-Xss2m`. What changes, and what does
  that tell you about platform-thread stacks?
- Start any long-running Java program with `-XX:NativeMemoryTracking=summary`, run `jcmd <pid> VM.native_memory
  summary`, and explain why the total is larger than `-Xmx`.
- Name the error for each: a recursive descent parser on deeply nested input; a plugin system that reloads plugins
  without dropping old class loaders; a server that creates a platform thread per connection.
- Explain why the first thousand calls of a method can be slower than the next million.

## References
- [Java 21 VM guide](https://docs.oracle.com/en/java/javase/21/vm/index.html)
- [jcmd diagnostic commands](https://docs.oracle.com/en/java/javase/21/docs/specs/man/jcmd.html)
- [JVM Specification, chapter 5: loading, linking and initializing](https://docs.oracle.com/javase/specs/jvms/se21/html/jvms-5.html)
- [Native Memory Tracking](https://docs.oracle.com/en/java/javase/21/vm/native-memory-tracking.html)
- [JEP 519: Compact Object Headers](https://openjdk.org/jeps/519)
- [JEP 514: Ahead-of-Time Command-Line Ergonomics](https://openjdk.org/jeps/514)
