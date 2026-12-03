**Baseline:** Java 25 (the latest LTS, September 2025) and Java 27 (the newest feature release, September 2026), as of December 2026. The example runs on Java 21 or later. **Who this is for:** Java developers who get asked "what changed in Java X?" and want an answer that is precise, dated and short.

Version questions test two things: whether your Java knowledge is current, and whether you can reason about upgrades. The Java Interviews track, step 1, gives the four-move answer structure. This lesson gives you the release facts the rest of this topic hangs on.

## The release model

- **Six-month feature releases.** Since Java 10 (JEP 322), a new feature release ships every March and September. Version strings follow `$FEATURE.$INTERIM.$UPDATE.$PATCH`, so `21.0.5` is the fifth update of Java 21. Before Java 9, versions looked like `1.8.0_412`.
- **Update releases** fix bugs and security issues for a feature release. They never add language features.
- **LTS releases.** Oracle's support roadmap names Java SE **8, 11, 17, 21 and 25** as LTS releases, and says future LTS releases will come every two years, the next planned being **Java 29 in September 2027**. The OpenJDK pages put it carefully: JDK 25 "will be a long-term support (LTS) release from most vendors". LTS is a support promise from a vendor, not a property of the code.
- **Non-LTS releases** (22, 23, 24, 26, 27) are complete, production-quality releases. They just stop getting updates once the next release arrives, unless a vendor sells longer support.

| Release | General availability (openjdk.org) | Headline for interviews |
|---|---|---|
| 8 (LTS) | 18 March 2014 | Lambdas, streams, `java.time`, default methods |
| 11 (LTS) | 25 September 2018 | `HttpClient`, `var` in lambdas, Java EE modules removed |
| 17 (LTS) | 14 September 2021 | Sealed classes final, strong encapsulation of JDK internals |
| 21 (LTS) | 19 September 2023 | Virtual threads, pattern matching for `switch`, record patterns |
| 25 (LTS) | 16 September 2025 | Scoped values, compact source files, flexible constructor bodies |
| 26 | 17 March 2026 | Applet API removed, HTTP/3 for `HttpClient` |
| 27 | 15 September 2026 | G1 default in all environments, compact object headers by default |

## How a feature becomes final

Most language and API features arrive in stages, and interviewers like candidates who know the difference:

- **Incubator module** (JEP 11): an API in a `jdk.incubator.*` module, for feedback. The Vector API has been incubating since Java 16.
- **Preview** (JEP 12): a complete feature that is off by default. You need `--enable-preview` together with `--release N` at compile time, and `--enable-preview` at run time, and it only works on that exact release.
- **Experimental** VM features need `-XX:+UnlockExperimentalVMOptions`.
- **Final** (sometimes called "standard" or "product"): on by default, covered by compatibility rules.

So "records came in Java 14" is a weak answer. "Records were previewed in 14 and 15 and became final in 16 (JEP 395), so 17 was the first LTS with them" is a strong one.

## How to answer "what changed in Java X?"

1. **Name three headline features, with the release they became final.** Pick ones you can explain.
2. **Show one in code**, in a line or two.
3. **Name one thing that breaks on upgrade**, such as removed modules or strong encapsulation.
4. **Connect it to your work:** "We moved from 11 to 17, and the only real breakage was a library doing deep reflection."

Don't guess numbers. If asked which versions companies run, say what you know of that company's stack. "Spring Boot 3 and later need at least Java 17" is a fact you can stand on; a market-share percentage from memory is not.

## Starter questions

**Q: What is an LTS release, and which Java releases are LTS?**
A long-term support release is one that vendors commit to patch for years. Oracle lists 8, 11, 17, 21 and 25, with the next planned for Java 29 in September 2027. The trap is thinking non-LTS releases are betas: they are full releases with a short update window.

**Q: How often is Java released?**
A feature release every six months, in March and September, since Java 10 (JEP 322). Update releases come between them. Features are not held back for a release: whatever is ready by the cut-off ships.

**Q: What is a JEP?**
A JDK Enhancement Proposal: the document that describes a change to the JDK, with its status and target release. Quoting a JEP number ("virtual threads, JEP 444") shows you read the source, not a blog.

**Q: What is a preview feature?**
A finished but not yet permanent feature, disabled by default (JEP 12). You enable it with `--enable-preview` and `--release N` on the exact release N. It can change or disappear in the next release, so it doesn't belong in production code.

## Beginner questions

**Q: How do you find out which Java a running service uses?**
`java -version` on the box shows only what's on the `PATH`, which may not be what the service uses. Ask the process: `jcmd <pid> VM.version`, or log `Runtime.version()` at start-up. In a container, check the base image tag too.

**Q: What does `javac --release 17` do that `-source 17 -target 17` doesn't?**
`--release` (Java 9, JEP 247) also compiles against the **API** of Java 17. With `-source`/`-target` on a newer JDK, code can call a method that exists only in the newer JDK, compile cleanly, then fail with `NoSuchMethodError` on Java 17.

**Q: You get `UnsupportedClassVersionError`. What happened?**
A class was compiled for a newer release than the JVM running it. The message names the class-file major version: 52 is Java 8, 55 is 11, 61 is 17, 65 is 21 and 69 is 25. Either run on a newer JVM or compile with `--release` for the older one.

## Intermediate questions

**Q: Should a new service start on the latest feature release or the latest LTS?**
Usually the latest LTS (25 today), because frameworks, agents and base images test against it and it gets updates for years. A team that upgrades every six months as routine can run the latest feature release and get features sooner. The trade-off is operational, not technical.

**Q: Can a library compiled for Java 21 run on Java 17? Can a Java 8 library run on 21?**
Not the first: the JVM rejects newer class files. Usually yes for the second, because Java is very backward compatible, but it fails if the library uses removed APIs (JAXB from the JDK, Nashorn) or deep reflection into JDK internals.

**Q: How would you support Java 17 and 25 users from one library?**
Compile with `--release 17` so you can't accidentally use newer APIs. Test on both in CI. If you need a newer API on newer JDKs, a multi-release JAR (Java 9, JEP 238) can hold version-specific classes under `META-INF/versions/N`.

## Final-round questions

**Q: Your platform is on Java 11. Do you go to 17, 21 or 25?**
Go straight to 25 unless something pins you lower. Every LTS hop has the same kind of work: dependency upgrades, removed APIs, strong encapsulation. Doing it once is cheaper than twice. Check that the framework (Spring Boot 3.5 supports up to Java 25; 4.2 up to 27), the build plugins, the agents and the container images all support the target. Roll it out service by service behind normal canaries.

**Q: An interviewer says "Java 17 is the newest Java". How do you correct them politely?**
"17 was the LTS before last. 21 came in September 2023 and 25 in September 2025, and 27 is the current feature release." Then offer what matters: "Most of what I'd use daily since 17 is virtual threads and pattern matching for `switch`, both final in 21."

**Q: How do you keep up with Java changes without reading every JEP?**
Read the JDK project page for each release (it lists the JEPs), and read in full only the final JEPs that touch your code. Track preview features you care about across releases, because their design changes before they're final.

## Worked example

Save as `VersionDecoder.java`. It decodes version strings in the old and new schemes and labels the LTS ones. The strings are examples of each format.

```java
import java.util.List;

public class VersionDecoder {
    // LTS feature releases named by Oracle's support roadmap (December 2026).
    static final List<Integer> LTS = List.of(8, 11, 17, 21, 25);

    static int feature(String version) {
        if (version.startsWith("1.")) {                 // Java 8 and earlier: 1.8.0_412
            return Integer.parseInt(version.split("[.]")[1]);
        }
        return Runtime.Version.parse(version).feature(); // Java 9+: $FEATURE.$INTERIM.$UPDATE.$PATCH
    }

    public static void main(String[] args) {
        for (String v : List.of("1.8.0_412", "11.0.25+9", "17.0.13+11", "21.0.5+11-LTS", "25.0.1+8", "26.0.1+9")) {
            int f = feature(v);
            String kind = LTS.contains(f) ? "LTS" : "feature release";
            System.out.printf("%-14s -> Java %d, %s%n", v, f, kind);
        }

        var v = Runtime.Version.parse("21.0.5+11-LTS");
        System.out.println("update " + v.update() + ", build " + v.build().orElseThrow()
                + ", optional " + v.optional().orElse("none"));

        try {
            Runtime.Version.parse("1.8.0_412");
        } catch (IllegalArgumentException e) {
            System.out.println("Runtime.Version rejects the old 1.x scheme");
        }

        // Feature detection beats string parsing: code compiled for 17+ can rely on records.
        System.out.println("running on 17 or later: " + (Runtime.version().feature() >= 17));
    }
}
```

Run `java VersionDecoder.java`. Expected output:

```text
1.8.0_412      -> Java 8, LTS
11.0.25+9      -> Java 11, LTS
17.0.13+11     -> Java 17, LTS
21.0.5+11-LTS  -> Java 21, LTS
25.0.1+8       -> Java 25, LTS
26.0.1+9       -> Java 26, feature release
update 5, build 11, optional LTS
Runtime.Version rejects the old 1.x scheme
running on 17 or later: true
```

`Runtime.Version` (Java 9, JEP 223) parses only the new scheme, so code that still sees `1.8` strings needs its own branch. The `-LTS` suffix is optional build information that vendors may add.

## Practise it

**Practice:** Pick a company you'd like to work for and find what Java and framework versions it runs, from job adverts or engineering posts. Then prepare a 60-second answer to "What changed between Java 11 and 17?" with three features, their JEPs, one migration risk and one line of code. Record it and check every release number against the JEP pages.

## References
- [Oracle Java SE support roadmap](https://www.oracle.com/java/technologies/java-se-support-roadmap.html)
- [JDK project: releases and their JEPs (OpenJDK)](https://openjdk.org/projects/jdk/)
- [JEP 322: Time-Based Release Versioning](https://openjdk.org/jeps/322)
- [JEP 12: Preview Features](https://openjdk.org/jeps/12)
