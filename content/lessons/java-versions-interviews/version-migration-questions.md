**Baseline:** upgrades from Java 8 to 11, 17, 21 and 25, as of December 2026. The example runs on Java 21 and gives the same output on 25. **Prerequisites:** the earlier lessons in this topic. The Java Interviews track, step 12, covers production debugging in general.

Senior interviews rarely ask "what's new in Java 17". They ask "how did you upgrade, what broke, and how did you find out?" A good answer names the specific removal or change, the error you saw and the tool that found it.

## What breaks at each hop

| Hop | What breaks | Typical symptom |
|---|---|---|
| 8 → 9+ | Version strings now `9`, `11`, not `1.9` (JEP 223) | Scripts and libraries that parse `java.version` fail |
| 8 → 9+ | `rt.jar`, `tools.jar`, the extension and endorsed mechanisms removed (JEP 220) | Build plugins can't find `tools.jar`; `-Djava.ext.dirs` rejected |
| 8 → 9+ | The application class loader is no longer a `URLClassLoader` | `ClassCastException` in code that cast it to add JARs |
| 8 → 9+ | `_` is no longer a legal identifier (JEP 213) | Compile errors in old code |
| 8 → 11 | Java EE and CORBA modules removed (JEP 320): JAXB, JAX-WS, JAF, Common Annotations, JTA, CORBA | `ClassNotFoundException: javax.xml.bind.JAXBContext` |
| 11 → 17 | Nashorn removed (15); CMS removed (14); Pack200 removed (14); RMI Activation removed (17) | `getEngineByName("nashorn")` returns `null`; JVM won't start with old GC flags |
| 11 → 17 | JDK internals strongly encapsulated (16, 17) | `InaccessibleObjectException` from old libraries |
| 17 → 21 | UTF-8 default charset (18) | Mojibake where code relied on a Windows code page |
| 17 → 21 | Dynamic agent loading warns (21, JEP 451); `Thread.stop` throws `UnsupportedOperationException` | Warnings from mocking and profiling tools that attach at run time |
| 21 → 25 | Security Manager can't be enabled (24, JEP 486) | JVM refuses to start with `-Djava.security.manager` |
| 21 → 25 | Warnings for `sun.misc.Unsafe` memory access (24, JEP 498) and JNI (24, JEP 472) | `WARNING:` lines at start-up from old libraries |
| 21 → 25 | 32-bit x86 port removed (25, JEP 503); ZGC's non-generational mode removed (24) | No 32-bit builds; `-XX:-ZGenerational` ignored with a warning |

Deprecated for removal but still present in 25: finalization (JEP 421, since 18), and many APIs marked `@Deprecated(forRemoval = true)`. The Applet API, deprecated for removal in 17, was removed in Java 26 (JEP 504).

## `javax` to `jakarta` is not a JDK change

Spring Boot 3 moved from Java EE to **Jakarta EE**, whose version 9 renamed packages such as `javax.persistence` and `javax.servlet` to `jakarta.*`. That arrived at the same time as Spring Boot 3's Java 17 baseline, so people blame Java 17 for it. It's a framework and specification change. Packages that are part of Java SE, such as `javax.sql`, `javax.crypto` and `javax.net.ssl`, kept their names.

## The toolbox

- **`jdeps --jdk-internals app.jar`** lists class-level uses of JDK internal APIs and suggests replacements.
- **`jdeprscan --release 25 --for-removal app.jar`** lists uses of APIs deprecated for removal.
- **`javac --release N`** (JEP 247) compiles against release N's API, so you can build on a new JDK while still targeting an older runtime.
- **`-Xlint:deprecation,removal`** shows compiler warnings for deprecated APIs.
- **Run the test suite on the new JDK in CI** before changing production, including the early-access builds of the next release if you want warning before others.
- **Read the messages:** `InaccessibleObjectException` names the module and package to open; `UnsupportedClassVersionError` names the class-file version.

## Starter questions

**Q: Why did JAXB disappear in Java 11?**
JEP 320 removed the Java EE and CORBA modules from the JDK, because they were copies of Java EE technologies that had evolved separately. Add JAXB as a normal dependency, now the Jakarta XML Binding API and an implementation.

**Q: What does `jdeps` do in a migration?**
It analyses class files for dependencies. `--jdk-internals` lists uses of internal JDK APIs that strong encapsulation will block, with suggested replacements where they exist.

**Q: Is moving from `javax.persistence` to `jakarta.persistence` part of the Java 17 upgrade?**
No. It's the Jakarta EE 9 namespace change, which Spring Boot 3 and Hibernate 6 adopted. You can run `javax` code on Java 17 with older frameworks, and `jakarta` code needs no particular JDK beyond what the framework requires.

## Beginner questions

**Q: An app worked on Java 8 and fails on 11 with `ClassNotFoundException: javax.xml.bind.JAXBContext`. Fix it.**
Add the JAXB API and a runtime implementation as dependencies, choosing the `javax` or `jakarta` package line that matches your other libraries. The same applies to `javax.annotation.PostConstruct` (Common Annotations) and JAX-WS.

**Q: How do you find code that uses APIs which will be removed?**
`jdeprscan --for-removal` over your JARs, compiler warnings with `-Xlint:removal`, and the Javadoc's "Deprecated for removal" list for your target release. Fix these first, because a later release can delete them without another warning period.

**Q: After an upgrade, accented characters in a report are wrong on Windows. What changed?**
Java 18 made UTF-8 the default charset (JEP 400). Code that wrote with the default and was read by something expecting the Windows code page, or the reverse, now disagrees. Pass the charset explicitly on both sides. As a stopgap, `-Dfile.encoding=COMPAT` restores the old behaviour.

## Intermediate questions

**Q: Should you add `--add-opens` flags to make an old library work on 17?**
Only as a short-term, documented exception, for the exact package the error names. The real fix is upgrading the library. Each `--add-opens` re-opens a hole in encapsulation and has to be carried into every launch script, container and test runner.

**Q: Your 8 to 17 upgrade fails at JVM start-up, not at compile time. What are the usual causes?**
Removed or obsolete JVM flags: CMS options, `-XX:PermSize` and `-XX:MaxPermSize` (Metaspace since 8), old GC logging flags replaced by unified `-Xlog`, and `--illegal-access`. On Java 21, `-XX:MaxPermSize` and `-XX:+PrintGCDateStamps` stop the JVM with `Unrecognized VM option`, while `-XX:+PrintGCDetails` and `--illegal-access` only print a warning. Obsolete flags warn for a while, then expire. Clean the flags before blaming the code.

**Q: Why might tests pass on 21 but print warnings on 25?**
Java 24 started warning when code uses the memory-access methods of `sun.misc.Unsafe` (JEP 498) or loads native libraries through JNI without `--enable-native-access` (JEP 472). The code still works today; the warnings say it will need changing. Find which library prints them, upgrade it, and only then decide whether to enable native access explicitly.

**Q: What is the safest order for a multi-service upgrade?**
Build tooling first: Maven or Gradle and their plugins, compiled with `--release` at the old level. Then libraries and frameworks to versions that support both JDKs. Then run CI on both JDKs. Then switch the runtime image per service, behind canaries, watching GC, latency and error logs. Raise `--release` to the new level last, once nothing needs to run on the old JDK.

## Final-round questions

**Q: You own 40 services on Java 11. Plan the move to 25.**
Inventory: JDK, framework and agent versions per service, and JVM flags from every launch script and Helm chart. Scan with `jdeps --jdk-internals` and `jdeprscan --for-removal`. Upgrade the framework first, which for Spring means Boot 3 or 4 and therefore the `jakarta` namespace. Add a Java 25 CI job to every service and burn down failures. Start with low-risk services, compare dashboards before and after, and keep the old image for fast rollback. Set a deadline for the last service, because two JDKs in production doubles patching work.

**Q: A library you depend on is abandoned and does deep reflection into `java.util`. What are your options?**
Replace it with a maintained alternative. Fork it and fix the reflection, using public APIs or `MethodHandles.privateLookupIn` on your own classes. Or carry a narrow `--add-opens java.base/java.util=ALL-UNNAMED` with a ticket to remove it. In the interview, say which you'd choose and why, including the cost of owning a fork.

**Q: How do you prove the upgrade didn't make things slower?**
Compare like with like: the same load test, the same heap settings and the same collector before and after, because the default collector or its tuning may have changed. Look at latency percentiles, GC pauses and allocation rate, not just averages. Then watch production canaries. Java 24 to 25 features such as compact object headers and the AOT cache are separate experiments: turn them on one at a time.

## Worked example

Save as `MigrationProbe.java`. It checks, on the running JDK, several things that break when code written for Java 8 meets a modern JDK.

```java
import java.nio.charset.Charset;
import java.util.*;
import javax.script.ScriptEngineManager;

public class MigrationProbe {
    interface Check { void run() throws Exception; }

    static String probe(String name, Check check) {
        try {
            check.run();
            return name + ": ok";
        } catch (Exception e) {
            return name + ": " + e.getClass().getSimpleName();
        }
    }

    public static void main(String[] args) {
        List<String> report = new ArrayList<>();
        // Removed in 11 (JEP 320): JAXB, JAX-WS, JAF, Common Annotations, CORBA, JTA. Add the jars yourself.
        report.add(probe("JAXB in the JDK", () -> Class.forName("javax.xml.bind.JAXBContext")));
        report.add(probe("@PostConstruct in the JDK", () -> Class.forName("javax.annotation.PostConstruct")));
        // Removed in 15 (JEP 372): the Nashorn engine. javax.script stays, but finds no engine.
        report.add("nashorn engine: " + new ScriptEngineManager().getEngineByName("nashorn"));
        // Strongly encapsulated in 16 and 17 (JEPs 396, 403): deep reflection into java.* fails.
        report.add(probe("setAccessible on HashMap.table",
                () -> HashMap.class.getDeclaredField("table").setAccessible(true)));
        // Still there: sun.misc.Unsafe is exported by the jdk.unsupported module.
        report.add(probe("sun.misc.Unsafe", () -> Class.forName("sun.misc.Unsafe")));
        // Java 18 (JEP 400): the default charset no longer depends on the OS locale.
        report.add("default charset: " + Charset.defaultCharset());
        report.forEach(System.out::println);
    }
}
```

Run `java MigrationProbe.java`. Expected output:

```text
JAXB in the JDK: ClassNotFoundException
@PostConstruct in the JDK: ClassNotFoundException
nashorn engine: null
setAccessible on HashMap.table: InaccessibleObjectException
sun.misc.Unsafe: ok
default charset: UTF-8
```

On Java 8 the first two lines would say `ok`, Nashorn would return an engine, and `setAccessible` would succeed. The default charset would depend on the operating system's locale.

## Practise it

**Practice:** Run `jdeps --jdk-internals` and `jdeprscan --for-removal --release 25` against the JARs of a project you know (or a few old open-source JARs). Write a one-page migration note: what the tools found, what you'd upgrade, what you'd replace, and which JVM flags you'd delete. Then give the note as a three-minute spoken answer.

## References
- [Oracle JDK migration guide (Java SE 25)](https://docs.oracle.com/en/java/javase/25/migrate/)
- [JEP 320: Remove the Java EE and CORBA Modules](https://openjdk.org/jeps/320)
- [JEP 403: Strongly Encapsulate JDK Internals](https://openjdk.org/jeps/403)
- [JEP 486: Permanently Disable the Security Manager](https://openjdk.org/jeps/486)
- [`jdeps` tool reference (Java SE 25)](https://docs.oracle.com/en/java/javase/25/docs/specs/man/jdeps.html)
