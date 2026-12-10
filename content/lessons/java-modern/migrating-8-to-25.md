**Baseline:** Java 25 is the target. Every output here was run on JDK 25.0.5, and the worked example also on JDK 21;
where 21 behaves differently, the lesson says so. There is no Java 8 runtime in these runs: the Java 8 side is code
compiled with `--release 8`, which is what an old build produces.
**Prerequisites:** lesson "Java 9 to 11: modules, collection factories, var, HttpClient and the new String methods" in this topic.

## What you will learn

- What breaks at each step from Java 8 to 11, 17, 21 and 25, and which JEP made the change.
- How to find the breaks before users do, with `jdeps` and `jdeprscan`.
- Why `--release` is safer than `-source` and `-target`.
- An order of work for a real upgrade.

Most production Java code was written for 8, 11 or 17, and moving it to 25 is a common senior task and interview
topic ("What broke when you upgraded?"). The good news: almost nothing in the language was taken away. What breaks
is code that used removed modules, JDK internals, or behaviour that changed its default.

## The path and what each step removes

```mermaid
flowchart LR
    J8["Java 8"] -->|"modules, internals hidden at compile time, Java EE and CORBA removed"| J11["Java 11"]
    J11 -->|"Nashorn removed, internals strongly encapsulated"| J17["Java 17"]
    J17 -->|"UTF-8 default, Security Manager disallowed, finalization deprecated"| J21["Java 21"]
    J21 -->|"Security Manager disabled, Unsafe and JNI warnings"| J25["Java 25"]
```

Upgrading in one jump from 8 to 25 is possible, but walking the LTS releases in order tells you which change broke
what. The project's build can stay on one JDK while `--release` moves one step at a time.

**8 to 11.** The module system arrived in 9 (JEP 261), and most JDK internal APIs became inaccessible at compile time
(JEP 260); critical ones such as `sun.misc.Unsafe` stayed reachable in the `jdk.unsupported` module. The version
string changed from `1.8.0_402` to `9`, `11.0.22` (JEP 223). Java 11 removed the Java EE and CORBA modules (JEP 320):
`java.xml.ws` (JAX-WS), `java.xml.bind` (JAXB), `java.activation`, `java.xml.ws.annotation`, `java.corba` and
`java.transaction`. Code that used them needs the standalone libraries as ordinary dependencies.

**11 to 17.** Java 15 removed the Nashorn JavaScript engine and `jjs` (JEP 372). Java 16 strongly encapsulated JDK
internals by default (JEP 396), and Java 17 made `--illegal-access` obsolete (JEP 403), so the one flag that relaxed
encapsulation for everything is gone. Java 17 also deprecated the Security Manager for removal (JEP 411).

**17 to 21.** UTF-8 became the default charset (JEP 400, Java 18): code that read files with the platform charset on
Windows now reads UTF-8. From 18 the default of `java.security.manager` is `disallow`, so `System.setSecurityManager`
throws unless the command line allows it (JEP 411). Finalization is deprecated for removal (JEP 421, Java 18). The
JDK 20 and 21 API docs say `Thread.stop` always throws `UnsupportedOperationException`. Java 21 warns when an agent is
loaded into a running JVM (JEP 451).

**21 to 25.** Java 24 permanently disabled the Security Manager (JEP 486), warns on the first use of a memory-access
method of `sun.misc.Unsafe` (JEP 498, deprecated for removal in 23 by JEP 471), and warns about JNI use (JEP 472).
Java 25 removed the 32-bit x86 port (JEP 503).

## When it compiles but fails

`Legacy.java` was fine on Java 8:

```java
import javax.xml.bind.DatatypeConverter;

public class Legacy {
    public static void main(String[] args) {
        byte[] token = "learner-42".getBytes();
        System.out.println(DatatypeConverter.printBase64Binary(token));
    }
}
```

Compiled by JDK 25 for its own release, it fails at once:

```text
Legacy.java:1: error: package javax.xml.bind does not exist
import javax.xml.bind.DatatypeConverter;
                     ^
Legacy.java:6: error: cannot find symbol
        System.out.println(DatatypeConverter.printBase64Binary(token));
                           ^
  symbol:   variable DatatypeConverter
  location: class Legacy
2 errors
```

Compiled with `--release 8` it succeeds, because JAXB was part of Java SE 8, but it fails when it runs on JDK 25:

```text
$ javac --release 8 -d b Legacy.java
warning: [options] source value 8 is obsolete and will be removed in a future release
warning: [options] target value 8 is obsolete and will be removed in a future release
warning: [options] To suppress warnings about obsolete options, use -Xlint:-options.
3 warnings

$ java -cp b Legacy
Exception in thread "main" java.lang.NoClassDefFoundError: javax/xml/bind/DatatypeConverter
	at Legacy.main(Legacy.java:6)
Caused by: java.lang.ClassNotFoundException: javax.xml.bind.DatatypeConverter
	at java.base/jdk.internal.loader.BuiltinClassLoader.loadClass(BuiltinClassLoader.java:580)
	at java.base/java.lang.ClassLoader.loadClass(ClassLoader.java:490)
	... 1 more
```

This is how old JARs fail in production: the code was compiled long ago and breaks only when that path runs. The fix
here is `java.util.Base64`, which has been in the JDK since 8.

## jdeps: find what a JAR depends on

`jdeps` reads class files, so it works on third-party JARs without their source. On the class compiled above:

```text
$ jdeps --missing-deps b
b -> not found
   Legacy                                             -> javax.xml.bind.DatatypeConverter                   not found
```

`--jdk-internals` lists uses of JDK internal APIs. `Internals.java` uses two: `sun.misc.Unsafe` and
`sun.security.util.HexDumpEncoder`:

```java
import java.lang.reflect.Field;
import sun.misc.Unsafe;

public class Internals {
    public static void main(String[] args) throws Exception {
        Field f = Unsafe.class.getDeclaredField("theUnsafe");
        f.setAccessible(true);
        Unsafe unsafe = (Unsafe) f.get(null);
        long address = unsafe.allocateMemory(8);
        unsafe.putLong(address, 42L);
        System.out.println("off-heap long: " + unsafe.getLong(address));
        unsafe.freeMemory(address);
        System.out.println("hex: " + new sun.security.util.HexDumpEncoder().encode("Hi".getBytes()).trim());
    }
}
```

Plain `javac` refuses it ("package sun.security.util is not visible") and needs
`--add-exports java.base/sun.security.util=ALL-UNNAMED`. `jdeps --jdk-internals` on the result:

```text
c -> java.base
c -> jdk.unsupported
   Internals                                          -> sun.misc.Unsafe                                    JDK internal API (jdk.unsupported)
   Internals                                          -> sun.security.util.HexDumpEncoder                   JDK internal API (java.base)

Warning: JDK internal APIs are unsupported and private to JDK implementation that are
subject to be removed or changed incompatibly and could break your application.
Please modify your code to eliminate dependence on any JDK internal APIs.
For the most recent update on JDK internal API replacements, please check:
https://wiki.openjdk.org/display/JDK8/Java+Dependency+Analysis+Tool

JDK Internal API                         Suggested Replacement
----------------                         ---------------------
sun.misc.Unsafe                          See https://openjdk.org/jeps/260
```

Running it on JDK 25 shows both kinds of trouble: the JEP 498 warning for `Unsafe`, then an error for the
encapsulated class, because a compile-time export does not carry over to run time:

```text
WARNING: A terminally deprecated method in sun.misc.Unsafe has been called
WARNING: sun.misc.Unsafe::allocateMemory has been called by Internals (file:/D:/2026/j29/c/)
WARNING: Please consider reporting this to the maintainers of class Internals
WARNING: sun.misc.Unsafe::allocateMemory will be removed in a future release
off-heap long: 42
Exception in thread "main" java.lang.IllegalAccessError: class Internals (in unnamed module @0x4aa298b7) cannot access class sun.security.util.HexDumpEncoder (in module java.base) because module java.base does not export sun.security.util to unnamed module @0x4aa298b7
	at Internals.main(Internals.java:13)
```

`--add-exports` (for access) and `--add-opens` (for deep reflection) on the `java` command are the escape hatches.
Treat each one as a ticket to remove the dependency, not as the fix.

## jdeprscan: find deprecated APIs

`jdeprscan` reports uses of deprecated JDK APIs. `OldHabits.java` overrides `finalize`, boxes with `new Integer`,
calls `runFinalization` and uses `isBlank` (Java 11):

```java
public class OldHabits {
    @Override
    protected void finalize() {
        System.out.println("cleaning up");
    }

    public static void main(String[] args) {
        Integer boxed = new Integer(42);
        Runtime.getRuntime().runFinalization();
        Thread.currentThread().getThreadGroup().getMaxPriority();
        System.out.println(boxed + " " + "  ".isBlank());
    }
}
```

```text
$ jdeprscan d
Directory d:
class OldHabits uses deprecated method java/lang/Integer::<init>(I)V 
class OldHabits uses deprecated method java/lang/Runtime::runFinalization()V (forRemoval=true)
class OldHabits overrides deprecated method java/lang/Object::finalize()V (forRemoval=true)
```

Start with `--for-removal`, which lists only the two `forRemoval=true` lines: those are the ones that will stop
compiling. Deprecation can also change between releases: JEP 390 marked the wrapper constructors for removal in 16,
and the JDK 17 docs show `forRemoval=true` on `Integer(int)`, but the JDK 25 docs show it as deprecated since 9
without `forRemoval`, which is why jdeprscan prints no flag for it.

## --release, not -source and -target

`-source 8 -target 8` checks the language level only; the code is still compiled against the JDK 25 class library.
`--release 8` (JEP 247) also uses the Java SE 8 API, so the `isBlank` call is caught:

```text
$ javac --release 8 -Xlint:-options -d e OldHabits.java
OldHabits.java:11: error: cannot find symbol
        System.out.println(boxed + " " + "  ".isBlank());
                                             ^
  symbol:   method isBlank()
  location: class String
1 error

$ javac -source 8 -target 8 -d f OldHabits.java
warning: [options] bootstrap class path is not set in conjunction with -source 8
  not setting the bootstrap class path may lead to class files that cannot run on JDK 8
    --release 8 is recommended instead of -source 8 -target 8 because it sets the bootstrap class path automatically
warning: [options] source value 8 is obsolete and will be removed in a future release
warning: [options] target value 8 is obsolete and will be removed in a future release
warning: [options] To suppress warnings about obsolete options, use -Xlint:-options.
OldHabits.java:3: warning: [removal] finalize() in Object has been deprecated and marked for removal
    protected void finalize() {
                   ^
OldHabits.java:9: warning: [removal] runFinalization() in Runtime has been deprecated and marked for removal
        Runtime.getRuntime().runFinalization();
                            ^
Note: OldHabits.java uses or overrides a deprecated API.
Note: Recompile with -Xlint:deprecation for details.
6 warnings
```

With `-source` and `-target` the class compiles, warnings and all, and javac itself says why that is risky: the call to
`isBlank`, which arrived in Java 11, sits in a class file marked for Java 8 and would fail when it runs there. JDK 25's `javac --help` lists
releases 8 to 25 for `--release`, and 8 already warns that it is obsolete. In Maven the compiler plugin's `release`
parameter does this, set with the `maven.compiler.release` property.

## An order of work

1. Build with the new JDK but `--release` set to the old one; fix what the new compiler reports.
2. Run `jdeps --jdk-internals` and `jdeps --missing-deps` on your code and every dependency JAR.
3. Run `jdeprscan --for-removal`; plan replacements.
4. Upgrade or replace the libraries that the reports name before you change the JDK in production.
5. Move `--release` up one LTS at a time, run the full test suite, and read the JVM warnings in the logs.
6. Remove `--add-opens` and `--add-exports` flags one by one as the libraries that needed them are fixed.

## Common mistakes

- Using `-source`/`-target` instead of `--release`, so calls to newer APIs pass the build and fail in production.
- Parsing `java.version` by hand. Use `Runtime.version().feature()`.
- Adding a broad `--add-opens` to make the stack traces go away and never removing it.
- Ignoring JVM warnings about `Unsafe`, JNI, agents or final fields: each one names a future failure.
- Assuming files are read the same way after 18 on Windows: the default charset is UTF-8 now. Pass a charset.
- Scanning only your own code. `jdeps` and `jdeprscan` work on class files, so run them on the dependency JARs too.

## Worked example

`MigrationCheck.java` runs the checks a migration test suite might contain: version parsing, a removed module,
a removed engine, deep reflection into `java.base`, the Security Manager, `Thread.stop` and the default charset.
`javac` prints three `[removal]` warnings for lines 67 and 68, which is the point.

```java
import java.lang.reflect.Field;
import java.nio.charset.Charset;
import java.util.Base64;
import javax.script.ScriptEngineManager;

public class MigrationCheck {
    // How many Java 8 era libraries read the version: the number after "1.".
    static String oldWay(String version) {
        try {
            return "" + Integer.parseInt(version.split("[.]")[1]);
        } catch (RuntimeException e) {
            return e.getClass().getSimpleName();
        }
    }

    // Java 9 and later (JEP 223): parse the version and ask for the feature release.
    static String newWay(String version) {
        try {
            return "" + Runtime.Version.parse(version).feature();
        } catch (IllegalArgumentException e) {
            return e.getClass().getSimpleName();
        }
    }

    static String present(String className) {
        try {
            Class.forName(className);
            return "present";
        } catch (ClassNotFoundException e) {
            return "missing";
        }
    }

    // Runs a step that newer JDKs refuse, and names what it threw.
    static String attempt(Runnable step) {
        try {
            step.run();
            return "allowed";
        } catch (RuntimeException e) {
            return e.getClass().getSimpleName();
        }
    }

    static void openStringValue() {
        try {
            Field value = String.class.getDeclaredField("value");
            value.setAccessible(true);
        } catch (NoSuchFieldException e) {
            throw new IllegalStateException(e);
        }
    }

    public static void main(String[] args) {
        StringBuilder before = new StringBuilder("1 old parser:");
        StringBuilder after = new StringBuilder("2 Runtime.Version:");
        for (String v : new String[] {"1.8.0_402", "11.0.22", "25"}) {
            before.append(' ').append(v).append(" -> ").append(oldWay(v)).append(';');
            after.append(' ').append(v).append(" -> ").append(newWay(v)).append(';');
        }
        System.out.println(before);
        System.out.println(after);
        System.out.println("3 javax.xml.bind.DatatypeConverter " + present("javax.xml.bind.DatatypeConverter")
            + ", java.util.Base64 gives " + Base64.getEncoder().encodeToString("learner-42".getBytes()));
        System.out.println("4 nashorn script engine: " + new ScriptEngineManager().getEngineByName("nashorn"));
        System.out.println("5 setAccessible on String.value: " + attempt(MigrationCheck::openStringValue));
        System.out.println("6 System.setSecurityManager: "
            + attempt(() -> System.setSecurityManager(new SecurityManager())));
        System.out.println("7 Thread.stop: " + attempt(() -> new Thread(() -> {}).stop()));
        System.out.println("8 default charset: " + Charset.defaultCharset());
    }
}
```

Output on JDK 25:

```text
1 old parser: 1.8.0_402 -> 8; 11.0.22 -> 0; 25 -> ArrayIndexOutOfBoundsException;
2 Runtime.Version: 1.8.0_402 -> IllegalArgumentException; 11.0.22 -> 11; 25 -> 25;
3 javax.xml.bind.DatatypeConverter missing, java.util.Base64 gives bGVhcm5lci00Mg==
4 nashorn script engine: null
5 setAccessible on String.value: InaccessibleObjectException
6 System.setSecurityManager: UnsupportedOperationException
7 Thread.stop: UnsupportedOperationException
8 default charset: UTF-8
```

- Line 1: the old parser gets 8 right, reads `11.0.22` as 0 and crashes on `25`. Line 2 handles both new forms, and
  rejects `1.8.0_402`, which is not a valid version string under JEP 223.
- Lines 3 and 4: JAXB (JEP 320) and Nashorn (JEP 372) are gone; `Base64` is the JAXB replacement for this job.
- Line 5: strong encapsulation (JEPs 396 and 403). With `java --add-opens java.base/java.lang=ALL-UNNAMED` the line
  says `allowed`, and that flag is exactly what you want to remove later.
- Line 6: on 21 the same line prints the same exception, because the default has been `disallow` since 18. The
  difference shows with `-Djava.security.manager=allow`: JDK 21 installs it with a warning, while JDK 25 refuses to start:

```text
Error occurred during initialization of VM
java.lang.Error: A command line option has attempted to allow or enable the Security Manager. Enabling a Security Manager is not supported.
	at java.lang.System.initPhase3(java.base@25.0.5.1/System.java:1970)
```

The old `--illegal-access=permit` flag no longer helps: on 21 and 25 the JVM prints `Ignoring option
--illegal-access=permit; support was removed in 17.0` and line 5 still says `InaccessibleObjectException`.

## Practice and self-review

1. Run `jdeps --jdk-internals` and `jdeps --missing-deps` on a JAR from a project you know, and list what it reports.
2. Compile `OldHabits.java` with `--release 11`, then `--release 8`, and explain the difference.
3. Change `Legacy.java` to use `java.util.Base64` and check that both versions print the same text.
4. The Practice room exercise for this lesson asks for a version parser that handles the Java 8 and the Java 9+
   formats.

Self-review: for each of JAXB, Nashorn, `--illegal-access` and the Security Manager, name the release that removed or
disabled it and the JEP.

## References

- [Oracle JDK Migration Guide, Release 25](https://docs.oracle.com/en/java/javase/25/migrate/index.html)
- [JEP 261: Module System](https://openjdk.org/jeps/261)
- [JEP 260: Encapsulate Most Internal APIs](https://openjdk.org/jeps/260)
- [JEP 223: New Version-String Scheme](https://openjdk.org/jeps/223)
- [JEP 320: Remove the Java EE and CORBA Modules](https://openjdk.org/jeps/320)
- [JEP 372: Remove the Nashorn JavaScript Engine](https://openjdk.org/jeps/372)
- [JEP 396: Strongly Encapsulate JDK Internals by Default](https://openjdk.org/jeps/396)
- [JEP 403: Strongly Encapsulate JDK Internals](https://openjdk.org/jeps/403)
- [JEP 390: Warnings for Value-Based Classes](https://openjdk.org/jeps/390)
- [JEP 400: UTF-8 by Default](https://openjdk.org/jeps/400)
- [JEP 411: Deprecate the Security Manager for Removal](https://openjdk.org/jeps/411)
- [JEP 421: Deprecate Finalization for Removal](https://openjdk.org/jeps/421)
- [JEP 451: Prepare to Disallow the Dynamic Loading of Agents](https://openjdk.org/jeps/451)
- [JEP 471: Deprecate the Memory-Access Methods in sun.misc.Unsafe for Removal](https://openjdk.org/jeps/471)
- [JEP 498: Warn upon Use of Memory-Access Methods in sun.misc.Unsafe](https://openjdk.org/jeps/498)
- [JEP 472: Prepare to Restrict the Use of JNI](https://openjdk.org/jeps/472)
- [JEP 486: Permanently Disable the Security Manager](https://openjdk.org/jeps/486)
- [JEP 503: Remove the 32-bit x86 Port](https://openjdk.org/jeps/503)
- [JEP 247: Compile for Older Platform Versions](https://openjdk.org/jeps/247)
- [The jdeps command (JDK 25)](https://docs.oracle.com/en/java/javase/25/docs/specs/man/jdeps.html)
- [The jdeprscan command (JDK 25)](https://docs.oracle.com/en/java/javase/25/docs/specs/man/jdeprscan.html)
- [The javac command (JDK 25)](https://docs.oracle.com/en/java/javase/25/docs/specs/man/javac.html)
- [Thread (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Thread.html)
- [Integer (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Integer.html)
- [Integer (JDK 17 API)](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/lang/Integer.html)
- [Runtime.Version (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Runtime.Version.html)
