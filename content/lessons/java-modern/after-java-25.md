**Baseline:** Java 25 for the code you run; JDK 26 and 27 for what changed after it. The worked example runs on 25
and on 21. The other outputs were run on JDK 25.0.5 and on the JDK 27.0.1 build from jdk.java.net, and say which.
**Prerequisites:** lesson "Java 22 to 25: unnamed variables, the FFM API, stream gatherers, compact source files, module imports, flexible constructors and scoped values" in this topic.

## What you will learn

- What JDK 26 and JDK 27 changed, and what is planned for JDK 28.
- How to read a JEP page: its header fields, its states, and the sections worth reading first.
- How preview features work: the flags, the class file mark, and why preview code from one release does not run
  on the next.
- How to decide whether a feature is safe to use in your project today.

Java 25 is the current LTS release and the baseline for Learn, but a new JDK ships every six months. Teams on 25
still meet the newer releases: in library release notes, in a Dockerfile's base image, and in interview questions such
as "what is new in Java?" This lesson gives you the method to answer that for any release, not only the ones below.

## The release train after 25

JDK 26 reached General Availability on 17 March 2026 and JDK 27 on 15 September 2026. JDK 28 is in Rampdown Phase One
(its feature set is frozen) and is planned for 9 March 2027. Oracle's support roadmap lists 26, 27 and 28 as non-LTS
releases and names Java 29, planned for September 2027, as the next LTS.

**JDK 26** (JEPs 500, 504, 516, 517, 522 to 526, 529, 530):

- *Final:* HTTP/3 for the HTTP Client API (JEP 517). It is opt-in: the default version stays HTTP/2.
- *Final:* the Applet API is removed (JEP 504). It was deprecated for removal in JDK 17.
- *Final:* warnings when deep reflection changes a `final` field (JEP 500, "Prepare to Make Final Mean Final").
- *JVM:* ahead-of-time object caching works with any garbage collector, including ZGC (JEP 516), and G1 needs less
  synchronization with application threads (JEP 522).
- *Still preview:* PEM encodings (second preview, JEP 524), structured concurrency (sixth, JEP 525), lazy constants
  (second, JEP 526), primitive types in patterns (fourth, JEP 530). The Vector API is in its eleventh incubator (JEP 529).

**JDK 27** (JEPs 523, 527, 531 to 534, 536 to 538):

- *JVM:* G1 is the default garbage collector in all environments (JEP 523), and compact object headers are on by
  default (JEP 534), cutting the header from 96 to 64 bits on 64-bit platforms.
- *Security:* hybrid post-quantum key exchange for TLS 1.3 (JEP 527), used by `javax.net.ssl` without code changes,
  and JFR can redact command-line arguments, environment variables and system properties in recordings (JEP 536).
- *Still preview:* lazy constants (third, JEP 531), primitive types in patterns (fifth, JEP 532), structured concurrency
  (seventh, JEP 533), PEM encodings (third, JEP 538). The Vector API is in its twelfth incubator (JEP 537).

**JDK 28, planned**: structured concurrency (JEP 543) and PEM encodings (JEP 542) become final; value objects arrive as
a preview (JEP 401); lazy constants get a fourth preview (JEP 547); a Simple JSON API arrives as an incubator (JEP 540).
Until 28 ships, treat these as plans.

## What the changes look like when you run them

`Probe.java` lists the HTTP versions, asks for the applet class, and changes a `private final` field through
reflection. It compiles on JDK 25 and on JDK 27:

```java
import java.lang.reflect.Field;
import java.net.http.HttpClient;
import java.util.Arrays;

public class Probe {
    static class Lesson {
        private final String title = "draft";
        String title() { return title; }
    }

    public static void main(String[] args) throws Exception {
        System.out.println("feature release " + Runtime.version().feature());
        System.out.println("HTTP versions " + Arrays.toString(HttpClient.Version.values()));
        try (HttpClient client = HttpClient.newHttpClient()) {
            System.out.println("default version " + client.version());
        }
        try {
            Class.forName("java.applet.Applet");
            System.out.println("java.applet.Applet found");
        } catch (ClassNotFoundException e) {
            System.out.println("java.applet.Applet: ClassNotFoundException");
        }
        Lesson entry = new Lesson();
        Field f = Lesson.class.getDeclaredField("title");
        f.setAccessible(true);
        f.set(entry, "changed");
        System.out.println("final field via reflection: " + f.get(entry));
    }
}
```

On JDK 25, then on JDK 27:

```text
feature release 25
HTTP versions [HTTP_1_1, HTTP_2]
default version HTTP_2
java.applet.Applet found
final field via reflection: changed
```

```text
feature release 27
HTTP versions [HTTP_1_1, HTTP_2, HTTP_3]
default version HTTP_2
java.applet.Applet: ClassNotFoundException
WARNING: Final field title in class Probe$Lesson has been mutated reflectively by class Probe in unnamed module @6eebc39e (file:/D:/j28/out/)
WARNING: Use --enable-final-field-mutation=ALL-UNNAMED to avoid a warning
WARNING: Mutating final fields will be blocked in a future release unless final field mutation is enabled
final field via reflection: changed
```

The warning is the JEP 500 default mode, `--illegal-final-field-mutation=warn`. With
`--illegal-final-field-mutation=deny`, `Field.set` throws instead (the lines after the exception):

```text
Exception in thread "main" java.lang.IllegalAccessException: class Probe (in unnamed module @6eebc39e) cannot set final field Probe$Lesson.title (in unnamed module @6eebc39e), unnamed module @6eebc39e is not allowed to mutate final fields
	at java.base/java.lang.reflect.Field.preSetFinal(Field.java:1516)
	at java.base/java.lang.reflect.Field.setFinal(Field.java:1459)
	at java.base/java.lang.reflect.Field.set(Field.java:921)
	at Probe.main(Probe.java:26)
```

JEP 500 says deny will become the default in a future release. Run your tests with deny now to find the libraries
that will break.

The collector change is visible with `-XX:+PrintFlagsFinal` on a small machine, simulated here with one CPU and a
1.5 GB heap (`-XX:ActiveProcessorCount=1 -Xmx1500m`). JDK 25 picks Serial:

```text
     bool UseCompactObjectHeaders                  = false                          {product lp64_product} {default}
     bool UseG1GC                                  = false                                     {product} {default}
     bool UseSerialGC                              = true                                      {product} {ergonomic}
```

JDK 27 picks G1, and compact headers are on by default:

```text
     bool UseCompactObjectHeaders                  = true                           {product lp64_product} {default}
     bool UseG1GC                                  = true                                      {product} {ergonomic}
     bool UseSerialGC                              = false                                     {product} {default}
```

## How to read a JEP

A JEP (JDK Enhancement Proposal) is the public design record of a change. The header tells you most of what you need:

- **Status** and **Release**: where it is in its life and which JDK it is for.
- **Type** and **Scope**: `SE` means the Java SE specification changes (JEP 517, JEP 543); `JDK` means a JDK-specific
  change (JEP 534); `Implementation` means only the implementation changes (JEP 523).
- **Owner**, **Component**, **Discussion** (the mailing list), **Reviewed by**, **Endorsed by**, **Created**,
  **Updated** and **Issue** (the bug-tracker id).

A feature JEP moves through these states, as JEP 2.0 describes. A JEP can also be closed as Withdrawn or Rejected:

```mermaid
stateDiagram-v2
    state "Proposed to Target" as PTT
    state "Closed / Delivered" as Delivered
    [*] --> Draft
    Draft --> Submitted: owner says it is ready
    Submitted --> Candidate: added to the JDK roadmap
    Candidate --> PTT: owner names a release
    PTT --> Targeted: project lead accepts
    Targeted --> Integrated: code in the main line
    Integrated --> Completed: tests done, only bug fixes left
    Completed --> Delivered: the release ships
    Delivered --> [*]
```

"Candidate" is only an idea worth considering, with no commitment to a release. On 10 December 2026, JEP 543 says
**Integrated, Release 28**: the code is in the JDK 28 branch, but no GA JDK has it final yet.

Then read **Summary** and **History** (which earlier JEPs previewed it, and what changed each round), then
**Non-Goals** (what it will not do: JEP 534 does not remove the old 96-bit header layout), then **Description**.

## How preview features work

JEP 12 defines a preview feature as fully specified and fully implemented, yet impermanent. After feedback it is made
final, with or without changes, or it is removed. String templates were previewed in 21 (JEP 430) and 22 (JEP 459) and
then withdrawn from 23 (JEP 465), so this can happen.

```mermaid
flowchart LR
    P["Preview in JDK N"] --> F{"Next release"}
    F -->|"changes or more time"| R["Preview again in N+1 (new JEP)"]
    R --> F
    F -->|"ready"| D["Final (new JEP)"]
    F -->|"not kept"| X["Removed"]
```

`Grade.java` uses a JDK 25 preview feature, a primitive type pattern in `switch` (JEP 507). Here is what each
step printed on JDK 25:

```java
public class Grade {
    static String band(int score) {
        return switch (score) {
            case 100 -> "perfect";
            case int s when s >= 50 -> "pass";
            case int s -> "retry";
        };
    }

    public static void main(String[] args) {
        System.out.println(band(100) + " " + band(72) + " " + band(31));
    }
}
```

```text
$ javac -d o1 Grade.java
Grade.java:5: error: primitive patterns are a preview feature and are disabled by default.
            case int s when s >= 50 -> "pass";
                 ^
  (use --enable-preview to enable primitive patterns)
1 error

$ javac --release 25 --enable-preview -d o2 Grade.java
Note: Grade.java uses preview features of Java SE 25.
Note: Recompile with -Xlint:preview for details.

$ java -cp o2 Grade
Error: LinkageError occurred while loading main class Grade
	java.lang.UnsupportedClassVersionError: Preview features are not enabled for Grade (class file version 69.65535). Try running with '--enable-preview'

$ java --enable-preview -cp o2 Grade
perfect pass retry
```

The class file says it uses preview features: the major version is 69 (Java 25) and the minor version has all 16 bits
set, 65535. The JVM specification allows such a file to load only on Java SE 25 with preview features enabled.
On JDK 27 the same class fails, and javac refuses the old release:

```text
$ java --enable-preview -cp o2 Grade          (JDK 27)
Error: LinkageError occurred while loading main class Grade
	java.lang.UnsupportedClassVersionError: Grade (class file version 69.65535) was compiled with preview features that are unsupported. This version of the Java Runtime only recognizes preview features for class file version 71.65535

$ javac --release 25 --enable-preview Grade.java   (JDK 27)
error: invalid source release 25 with --enable-preview
  (preview language features are only supported for release 27)
```

Incubator modules, such as the Vector API, are another channel: they are not resolved by default, so code on the
class path adds `--add-modules jdk.incubator.vector` (JEP 11). JEP 12 expects a preview API to be considerably more
complete and stable than an incubating API.

## Common mistakes

- Calling a feature "in Java 27" when it is in preview there. Check the JEP title: "(Seventh Preview)" means not final.
- Reading Status: Integrated as "released". Only Closed / Delivered with a shipped GA release is final.
- Building production code on a preview: every JDK upgrade forces a recompile, and the API may change, as lazy
  constants did when `StableValue` from JDK 25 was renamed and reshaped in JDK 26 (JEP 526).
- Ignoring the JEP 500 warnings. The default mode is planned to change to deny.
- Assuming the new default collector on small containers is harmless: on JDK 27 a one-CPU container gets G1, not
  Serial. Measure memory and latency after the upgrade.
- Reading third-party "what's new" lists instead of the project page and the JEPs.

## Worked example

`ReleaseTracker.java` holds the JEP history of five features as data. It reads the version of its own class file,
prints each feature's path from incubator or preview to final, and says what a developer on JDK 21 and on JDK 28 needs
to use each one. Run it with `java ReleaseTracker.java`, or compile it with `javac --release 25` first.

```java
import java.io.DataInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

public class ReleaseTracker {
    enum Kind { INCUBATOR, PREVIEW, FINAL }

    record Step(String feature, int jdk, int jep, Kind kind) {}

    // Newest GA release when this was written (JDK 27, September 2026). JDK 28 is planned.
    static final int CURRENT = 27;

    static final List<Step> STEPS = List.of(
        new Step("scoped values", 20, 429, Kind.INCUBATOR),
        new Step("scoped values", 21, 446, Kind.PREVIEW),
        new Step("scoped values", 22, 464, Kind.PREVIEW),
        new Step("scoped values", 23, 481, Kind.PREVIEW),
        new Step("scoped values", 24, 487, Kind.PREVIEW),
        new Step("scoped values", 25, 506, Kind.FINAL),
        new Step("structured concurrency", 19, 428, Kind.INCUBATOR),
        new Step("structured concurrency", 20, 437, Kind.INCUBATOR),
        new Step("structured concurrency", 21, 453, Kind.PREVIEW),
        new Step("structured concurrency", 22, 462, Kind.PREVIEW),
        new Step("structured concurrency", 23, 480, Kind.PREVIEW),
        new Step("structured concurrency", 24, 499, Kind.PREVIEW),
        new Step("structured concurrency", 25, 505, Kind.PREVIEW),
        new Step("structured concurrency", 26, 525, Kind.PREVIEW),
        new Step("structured concurrency", 27, 533, Kind.PREVIEW),
        new Step("structured concurrency", 28, 543, Kind.FINAL),
        new Step("PEM encodings", 25, 470, Kind.PREVIEW),
        new Step("PEM encodings", 26, 524, Kind.PREVIEW),
        new Step("PEM encodings", 27, 538, Kind.PREVIEW),
        new Step("PEM encodings", 28, 542, Kind.FINAL),
        new Step("lazy constants", 25, 502, Kind.PREVIEW),
        new Step("lazy constants", 26, 526, Kind.PREVIEW),
        new Step("lazy constants", 27, 531, Kind.PREVIEW),
        new Step("lazy constants", 28, 547, Kind.PREVIEW),
        new Step("primitive patterns", 23, 455, Kind.PREVIEW),
        new Step("primitive patterns", 24, 488, Kind.PREVIEW),
        new Step("primitive patterns", 25, 507, Kind.PREVIEW),
        new Step("primitive patterns", 26, 530, Kind.PREVIEW),
        new Step("primitive patterns", 27, 532, Kind.PREVIEW));

    // Reads the first 8 bytes of this class's own .class file: magic, minor, major.
    static String classFileVersion() throws IOException {
        try (InputStream in = ReleaseTracker.class.getResourceAsStream("ReleaseTracker.class");
             DataInputStream data = new DataInputStream(in)) {
            int magic = data.readInt();
            int minor = data.readUnsignedShort();
            int major = data.readUnsignedShort();
            return "magic %X, version %d.%d = Java %d, preview: %s".formatted(
                magic, major, minor, major - 44, minor == 0xFFFF ? "yes" : "no");
        }
    }

    // "incubator 19-20, preview 21-27 (7 rounds)" for the releases up to CURRENT.
    static String history(List<Step> steps) {
        List<String> parts = new ArrayList<>();
        for (Kind kind : List.of(Kind.INCUBATOR, Kind.PREVIEW)) {
            List<Step> ofKind = steps.stream()
                .filter(s -> s.kind() == kind && s.jdk() <= CURRENT).toList();
            if (ofKind.isEmpty()) continue;
            int first = ofKind.getFirst().jdk(), last = ofKind.getLast().jdk();
            String range = first == last ? "" + first : first + "-" + last;
            String rounds = kind == Kind.PREVIEW ? " (" + ofKind.size() + " rounds)" : "";
            parts.add(kind.name().toLowerCase() + " " + range + rounds);
        }
        return String.join(", ", parts);
    }

    static String status(List<Step> steps) {
        Step last = steps.getLast();
        if (last.kind() == Kind.FINAL && last.jdk() <= CURRENT)
            return "final in " + last.jdk() + " (JEP " + last.jep() + ")";
        if (last.jdk() > CURRENT)
            return "planned for " + last.jdk() + ": " + last.kind().name().toLowerCase() + " (JEP " + last.jep() + ")";
        return "not final, not in the next release's list";
    }

    // What a developer on a given JDK needs to use the feature.
    static String needs(List<Step> steps, int jdk) {
        Step latest = null;
        for (Step s : steps) if (s.jdk() <= jdk) latest = s;
        if (latest == null) return "a newer JDK";
        if (latest.kind() == Kind.FINAL) return "nothing";
        if (latest.jdk() < jdk) return "not available";  // a preview lives in one release only
        return latest.kind() == Kind.PREVIEW ? "--enable-preview" : "--add-modules";
    }

    public static void main(String[] args) throws IOException {
        System.out.println("1 " + classFileVersion());
        Map<String, List<Step>> byFeature = STEPS.stream()
            .collect(Collectors.groupingBy(Step::feature, LinkedHashMap::new, Collectors.toList()));
        int line = 2;
        for (var entry : byFeature.entrySet()) {
            System.out.println(line++ + " " + entry.getKey() + ": " + history(entry.getValue())
                + "; " + status(entry.getValue()));
        }
        for (int jdk : new int[] {21, 28}) {
            String row = byFeature.entrySet().stream()
                .map(e -> e.getKey() + " " + needs(e.getValue(), jdk))
                .collect(Collectors.joining(", "));
            String label = jdk > CURRENT ? " (planned)" : "";
            System.out.println(line++ + " on JDK " + jdk + label + ": " + row);
        }
    }
}
```

Output on JDK 25:

```text
1 magic CAFEBABE, version 69.0 = Java 25, preview: no
2 scoped values: incubator 20, preview 21-24 (4 rounds); final in 25 (JEP 506)
3 structured concurrency: incubator 19-20, preview 21-27 (7 rounds); planned for 28: final (JEP 543)
4 PEM encodings: preview 25-27 (3 rounds); planned for 28: final (JEP 542)
5 lazy constants: preview 25-27 (3 rounds); planned for 28: preview (JEP 547)
6 primitive patterns: preview 23-27 (5 rounds); not final, not in the next release's list
7 on JDK 21: scoped values --enable-preview, structured concurrency --enable-preview, PEM encodings a newer JDK, lazy constants a newer JDK, primitive patterns a newer JDK
8 on JDK 28 (planned): scoped values nothing, structured concurrency nothing, PEM encodings nothing, lazy constants --enable-preview, primitive patterns not available
```

Line 1 shows the version mark from the preview section: 69.0, with no preview bits. Compiled with `--release 21` on
JDK 21 it says 65.0 = Java 21; every other line is the same. Lines 2 to 6 compress five JEP histories. Line 8 shows
that primitive patterns are "not available" on JDK 28: a preview from 27 cannot be used there, and 28's list does not
include a new round. The table is data you keep up to date from the project pages. The method stays the same.

## Practice and self-review

1. Open the JDK 27 project page and the JEP for compact object headers by default (JEP 534). Write down its Type,
   Scope and Status, and one thing from its Non-Goals.
2. Compile a small class with JDK 25 and look at it with `javap -v`. Then compile it with `--enable-preview` and
   compare the minor version.
3. Add the Vector API to `STEPS` with an incubator step from 16 to 27, and check what line 8 says about it.
4. The Practice room exercise for this lesson asks for `canRun(major, minor, jdk, preview)`, which decides whether a
   class file loads on a given JDK.

Self-review: for structured concurrency, say which release previewed it first, how many previews it had, and what
its JEP 543 status means today.

## References

- [JDK 26 project page](https://openjdk.org/projects/jdk/26/)
- [JDK 27 project page](https://openjdk.org/projects/jdk/27/)
- [JDK 28 project page](https://openjdk.org/projects/jdk/28/)
- [Oracle Java SE Support Roadmap](https://www.oracle.com/java/technologies/java-se-support-roadmap.html)
- [JEP 12: Preview Features](https://openjdk.org/jeps/12)
- [JEP 11: Incubator Modules](https://openjdk.org/jeps/11)
- [JEP 2.0 proposal (JEP states)](https://cr.openjdk.org/~mr/jep/jep-2.0-02.html)
- [JEP 3: JDK Release Process](https://openjdk.org/jeps/3)
- [JEP 500: Prepare to Make Final Mean Final](https://openjdk.org/jeps/500)
- [JEP 504: Remove the Applet API](https://openjdk.org/jeps/504)
- [JEP 517: HTTP/3 for the HTTP Client API](https://openjdk.org/jeps/517)
- [JEP 523: Make G1 the Default Garbage Collector in All Environments](https://openjdk.org/jeps/523)
- [JEP 534: Compact Object Headers by Default](https://openjdk.org/jeps/534)
- [JEP 543: Structured Concurrency](https://openjdk.org/jeps/543)
- [JEP 542: PEM Encodings of Cryptographic Objects](https://openjdk.org/jeps/542)
- [JEP 547: Lazy Constants (Fourth Preview)](https://openjdk.org/jeps/547)
- [JEP 532: Primitive Types in Patterns, instanceof, and switch (Fifth Preview)](https://openjdk.org/jeps/532)
- [JEP 465: String Templates (withdrawn)](https://openjdk.org/jeps/465)
- [JVM Specification, Java SE 25, chapter 4 (class file versions)](https://docs.oracle.com/javase/specs/jvms/se25/html/jvms-4.html)
- [HttpClient.Version (JDK 27 API)](https://docs.oracle.com/en/java/javase/27/docs/api/java.net.http/java/net/http/HttpClient.Version.html)
- [The java command (JDK 27)](https://docs.oracle.com/en/java/javase/27/docs/specs/man/java.html)
- [JDK 27 builds (jdk.java.net)](https://jdk.java.net/27/)
