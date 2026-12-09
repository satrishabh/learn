**Baseline:** Java 25, Maven 3.10.2 and Gradle 9.9.3 (the current releases, checked on 2026-12-09), JUnit 6.1.3.
**Prerequisites:** "JDK setup and basics". You can compile and run one Java file.

## What you will learn

- What a build tool does, and the standard project layout that Maven and Gradle share.
- The same small project built with both: `pom.xml` against `build.gradle.kts`.
- Maven's lifecycle phases against Gradle's tasks.
- Dependencies: Maven scopes against Gradle configurations, transitive dependencies, and how each tool settles a
  version conflict.
- The wrapper (`mvnw`, `gradlew`): why every project should commit one, and how it checks what it downloads.

Where this shows up: every Java project you join, every CI pipeline, and every "it works on my machine" bug that turns
out to be a different library or tool version. Interviews ask "what is the difference between Maven and Gradle?",
"what does the `test` scope mean?" and "what is a transitive dependency?". Multi-module and reproducible builds are covered
later, in "Multi-module and reproducible builds: parent and aggregator POMs, Gradle multi-project builds and pinned
versions".

## What a build tool does

A real project has many source files, libraries, tests and a packaged artifact. A build tool describes all of that in a
file kept in version control, so every developer and the CI server build the same way. It downloads dependencies
(usually from Maven Central), compiles, runs the tests and packages a JAR.

Both tools use the same layout, which the Maven docs call the standard directory layout:

```text
slugs/
  pom.xml                    Maven's build file
  settings.gradle.kts        Gradle: the project's name (and its subprojects, if any)
  build.gradle.kts           Gradle's build file, in the Kotlin DSL
  src/main/java/...          application code
  src/main/resources/...     files packaged with it
  src/test/java/...          tests, never packaged
```

The main difference is style. A `pom.xml` is declarative XML with a fixed lifecycle; you configure plugins rather than
write logic. A Gradle build script is code (Kotlin or Groovy) that configures tasks, so custom steps are easier to add,
and so are builds nobody else can read. Both are widely used; Spring Initializr offers both.

## The lifecycle: Maven phases and Gradle tasks

Maven runs **phases** in a fixed order. Asking for a phase runs every phase before it, so `mvn package` compiles,
tests and then packages, and a failing test stops the build before the JAR is made. Each phase runs plugin goals; this
is the list `mvn package` printed for the worked example (real output, Maven 3.10.2):

```text
[INFO] --- resources:3.5.0:resources (default-resources)
[INFO] --- compiler:3.16.0:compile (default-compile)
[INFO] --- resources:3.5.0:testResources (default-testResources)
[INFO] --- compiler:3.16.0:testCompile (default-testCompile)
[INFO] --- surefire:3.6.1:test (default-test)
[INFO] --- jar:3.5.1:jar (default-jar)
```

Gradle runs **tasks**, each depending on others. The Java plugin's `build` task depends on `check` (which runs `test`)
and `assemble` (which runs `jar`). `gradle build` on the same project (real output, Gradle 9.9.3):

```text
> Task :compileJava
> Task :processResources NO-SOURCE
> Task :classes
> Task :jar
> Task :assemble
> Task :compileTestJava
> Task :processTestResources NO-SOURCE
> Task :testClasses
> Task :test
> Task :check
> Task :build
```

```mermaid
flowchart LR
    accTitle: Maven phases and Gradle tasks for the same build
    accDescr: Maven runs the phases compile, test and package in order, and package depends on test passing. Gradle's build task depends on check, which runs test, and on assemble, which runs jar; both depend on compileJava.
    subgraph Maven
        M1["compile"] --> M2["test"] --> M3["package (jar)"] --> M4["verify"] --> M5["install"]
    end
    subgraph Gradle
        G1["compileJava"] --> G2["jar"] --> G3["assemble"] --> G6["build"]
        G1 --> G4["test"] --> G5["check"] --> G6
    end
```

| You want to | Maven | Gradle |
|---|---|---|
| compile | `mvn compile` | `gradle compileJava` (or `classes`) |
| run the tests | `mvn test` | `gradle test` |
| build the JAR, tests included | `mvn package` | `gradle build` |
| JAR only, no tests | `mvn package -DskipTests` | `gradle assemble` |
| clean | `mvn clean` | `gradle clean` |
| output folder | `target/` | `build/` |

Gradle marks a task `UP-TO-DATE` and skips it when its inputs and outputs haven't changed (incremental build), and the
first build starts a background process, the daemon, with the message "subsequent builds will be faster".

## Dependencies and scopes

A dependency is named by coordinates: `groupId:artifactId:version`, such as `org.junit.jupiter:junit-jupiter:6.1.3`.
Where the dependency is visible is set by a **scope** in Maven and a **configuration** in Gradle:

| Needed for | Maven scope | Gradle configuration |
|---|---|---|
| compiling and running the app (the default) | `compile` | `implementation` (or `api` in a library, see below) |
| compiling only; the runtime provides it, e.g. a servlet container | `provided` | `compileOnly` |
| running only, not compiling | `runtime` | `runtimeOnly` |
| compiling and running tests | `test` | `testImplementation` |
| running tests only | `test` | `testRuntimeOnly` |

From the Maven docs: `compile` "is the default scope, used if none is specified"; `test` dependencies are "only
available for the test compilation and execution phases" and are not transitive. The `java-library` plugin adds Gradle's
`api` configuration for dependencies that are "transitively exported to consumers", while `implementation` is for those
that are "purely internal".

**Transitive dependencies.** You declare `junit-jupiter`; it brings what it needs. `mvn dependency:tree` shows the whole
tree (real output):

```text
[INFO] com.example:slugs:jar:1.0.0
[INFO] \- org.junit.jupiter:junit-jupiter:jar:6.1.3:test
[INFO]    +- org.junit.jupiter:junit-jupiter-api:jar:6.1.3:test
[INFO]    |  +- org.opentest4j:opentest4j:jar:1.3.0:test
[INFO]    |  +- org.junit.platform:junit-platform-commons:jar:6.1.3:test
[INFO]    |  +- org.apiguardian:apiguardian-api:jar:1.1.2:test
[INFO]    |  \- org.jspecify:jspecify:jar:1.0.0:test
[INFO]    +- org.junit.jupiter:junit-jupiter-params:jar:6.1.3:test
[INFO]    \- org.junit.jupiter:junit-jupiter-engine:jar:6.1.3:test
[INFO]       \- org.junit.platform:junit-platform-engine:jar:6.1.3:test
```

In Gradle, `gradle dependencies --configuration testRuntimeClasspath` prints the same kind of tree, with `(c)` for
constraints that come from the BOM and `(*)` where a subtree was already shown.

**Version conflicts.** When two dependencies need different versions of the same library, only one can be used, and
the two tools choose differently:

- **Maven** picks the "nearest definition", the version closest to your project in the tree; at the same depth, "the
  first declaration wins". The nearest one can be the *older* version.
- **Gradle** "considers all requested versions across the dependency graph and, by default, selects the highest
  version".

Either way, you can force a version: declare it yourself (Maven: in `<dependencyManagement>` or as a direct
dependency; Gradle: with a constraint or a `platform(...)`), or import a **BOM** that pins a whole family, as the worked
example does for JUnit.

## The wrapper

The wrapper is a small script committed with the project that downloads and runs the exact tool version the project
asks for, so nobody needs the right Maven or Gradle installed:

- **Maven:** `mvn wrapper:wrapper` adds `mvnw`, `mvnw.cmd` and `.mvn/wrapper/maven-wrapper.properties`. Then run
  `./mvnw package` (or `mvnw.cmd package` on Windows). By default the plugin installs the `only-script` type, which
  needs no JAR in the repository.
- **Gradle:** `gradle wrapper --gradle-version 9.9.3` adds `gradlew`, `gradlew.bat`, `gradle/wrapper/gradle-wrapper.jar`
  and `gradle/wrapper/gradle-wrapper.properties`. Then run `./gradlew build`.

The properties file names the version to download. Add the distribution's SHA-256 checksum
(`distributionSha256Sum` in both tools; the Gradle wrapper task takes `--gradle-distribution-sha256-sum`) so that the
wrapper refuses a download that was changed. With a wrong checksum, `./gradlew` stops before running anything (real
output, excerpt):

```text
Exception in thread "main" java.lang.RuntimeException: Verification of Gradle distribution failed!

Your Gradle distribution may have been tampered with.
Confirm that the 'distributionSha256Sum' property in your gradle-wrapper.properties file is correct and you are downloading the wrapper from a trusted source.
```

The Gradle docs add that `gradle-wrapper.jar` is "a binary file that will be executed on the computers of developers
and build servers", so check it is the official one when a change to it shows up in a pull request.

## Common mistakes

- Running `mvn install` when `mvn package` or `mvn verify` is enough; `install` copies the JAR into your local
  repository, where other local builds may pick up a stale copy.
- Test libraries in `compile` scope or `implementation`, so they ship with the application.
- `provided` or `compileOnly` for something nothing provides at runtime: it compiles, and then the class is missing
  when the application runs.
- Fixing a version conflict by guessing instead of reading `mvn dependency:tree` or `gradle dependencies`.
- Not committing the wrapper, or committing it without a checksum.
- Different JUnit artifact versions mixed by hand instead of a BOM.

## Worked example

The same project, built by Maven and by Gradle. Create these files in a `slugs` folder.

`pom.xml`:

```xml
<project xmlns="http://maven.apache.org/POM/4.0.0">
  <modelVersion>4.0.0</modelVersion>
  <groupId>com.example</groupId>
  <artifactId>slugs</artifactId>
  <version>1.0.0</version>

  <properties>
    <maven.compiler.release>25</maven.compiler.release>
    <project.build.sourceEncoding>UTF-8</project.build.sourceEncoding>
  </properties>

  <dependencyManagement>
    <dependencies>
      <dependency>
        <groupId>org.junit</groupId>
        <artifactId>junit-bom</artifactId>
        <version>6.1.3</version>
        <type>pom</type>
        <scope>import</scope>
      </dependency>
    </dependencies>
  </dependencyManagement>

  <dependencies>
    <dependency>
      <groupId>org.junit.jupiter</groupId>
      <artifactId>junit-jupiter</artifactId>
      <scope>test</scope>
    </dependency>
  </dependencies>

  <build>
    <plugins>
      <plugin>
        <artifactId>maven-surefire-plugin</artifactId>
        <version>3.6.1</version>
      </plugin>
    </plugins>
  </build>
</project>
```

`settings.gradle.kts`:

```kotlin
rootProject.name = "slugs"
```

`build.gradle.kts`:

```kotlin
plugins {
    java
}

group = "com.example"
version = "1.0.0"

repositories {
    mavenCentral()
}

dependencies {
    testImplementation(platform("org.junit:junit-bom:6.1.3"))
    testImplementation("org.junit.jupiter:junit-jupiter")
    testRuntimeOnly("org.junit.platform:junit-platform-launcher")
}

tasks.withType<JavaCompile>().configureEach {
    options.release = 25
    options.encoding = "UTF-8"
}

tasks.test {
    useJUnitPlatform()
}
```

`src/main/java/com/example/Slug.java`:

```java
package com.example;

import java.util.Locale;

public final class Slug {
    private Slug() {}

    /** "Hello, World!" -> "hello-world": lower case, runs of other characters become one hyphen, none at the ends. */
    public static String of(String title) {
        return title.strip().toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("^-|-$", "");
    }

    public static void main(String[] args) {
        System.out.println(of(String.join(" ", args)));
    }
}
```

`src/test/java/com/example/SlugTest.java`:

```java
package com.example;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;

class SlugTest {
    @Test
    void replacesSpacesWithHyphens() {
        assertEquals("hello-world", Slug.of("Hello World"));
    }

    @Test
    void dropsPunctuationAtTheEnds() {
        assertEquals("hello-world", Slug.of("  Hello, World! "));
    }

    @Test
    void keepsDigits() {
        assertEquals("java-25-released", Slug.of("Java 25 released"));
    }
}
```

From the `slugs` folder, run `mvn package`. The first run downloads the plugins and JUnit. The lines near the end
(JDK 25, Maven 3.10.2):

```text
[INFO] Tests run: 3, Failures: 0, Errors: 0, Skipped: 0
[INFO] 
[INFO] BUILD SUCCESS
```

`target/slugs-1.0.0.jar` is the result. Run `gradle build` in the same folder and Gradle builds
`build/libs/slugs-1.0.0.jar` from the same sources, ending with `BUILD SUCCESSFUL`. Gradle 9.9.3 needs a JVM between 17
and 27 to run, and supports Java 25 since 9.1.0.

What to notice:

- `maven.compiler.release` and `options.release` both compile for Java 25, the equivalent of `javac --release 25`.
- Both builds import JUnit's BOM and give the JUnit artifacts no version of their own.
- Gradle needs `useJUnitPlatform()` to run JUnit 6 tests, and JUnit's guide recommends declaring
  `junit-platform-launcher` as `testRuntimeOnly` to keep the JUnit versions aligned.

## Practice and self-review

1. Break `Slug.of`, run `mvn package` and `gradle build`, and confirm neither produces a new JAR.
2. Run `mvn dependency:tree` and `gradle dependencies --configuration testRuntimeClasspath`. Which libraries appear in
   one tree and not the other, and why might that be?
3. Add the wrappers with `mvn wrapper:wrapper` and `gradle wrapper`, then build with `./mvnw` and `./gradlew`.
4. The Practice room exercise for this lesson asks you to move a small project from one build tool to the other.

Self-review: why should JUnit not ship with your application, and what in each build file stops it?

## References

- [Maven: introduction to the build lifecycle](https://maven.apache.org/guides/introduction/introduction-to-the-lifecycle.html)
- [Maven: introduction to the dependency mechanism (scopes, nearest definition, BOMs)](https://maven.apache.org/guides/introduction/introduction-to-dependency-mechanism.html)
- [Maven: standard directory layout](https://maven.apache.org/guides/introduction/introduction-to-the-standard-directory-layout.html)
- [Maven Dependency Plugin: dependency:tree](https://maven.apache.org/plugins/maven-dependency-plugin/tree-mojo.html)
- [Maven Wrapper (only-script type, distributionSha256Sum)](https://maven.apache.org/tools/wrapper/)
- [Maven 3.10.2 release notes (requires Java 8 or above to run)](https://maven.apache.org/docs/3.10.2/release-notes.html)
- [Gradle 9.9.3: the Java plugin (tasks, configurations)](https://docs.gradle.org/9.9.3/userguide/java_plugin.html)
- [Gradle 9.9.3: the Java Library plugin (api and implementation)](https://docs.gradle.org/9.9.3/userguide/java_library_plugin.html)
- [Gradle 9.9.3: dependency resolution and version conflicts (highest version by default)](https://docs.gradle.org/9.9.3/userguide/graph_resolution.html)
- [Gradle 9.9.3: viewing and debugging dependencies](https://docs.gradle.org/9.9.3/userguide/viewing_debugging_dependencies.html)
- [Gradle 9.9.3: incremental build (UP-TO-DATE tasks)](https://docs.gradle.org/9.9.3/userguide/incremental_build.html)
- [Maven Surefire: skipping tests (-DskipTests)](https://maven.apache.org/surefire/maven-surefire-plugin/examples/skipping-tests.html)
- [Spring Initializr metadata: Maven and Gradle project types](https://start.spring.io/metadata/client)
- [Gradle 9.9.3: the Gradle Wrapper (files, checksum verification)](https://docs.gradle.org/9.9.3/userguide/gradle_wrapper.html)
- [Gradle 9.9.3: compatibility (JVM 17 to 27 to run Gradle, Java 25 since 9.1.0)](https://docs.gradle.org/9.9.3/userguide/compatibility.html)
- [JUnit User Guide 6.1.3: build support (Maven and Gradle setup)](https://docs.junit.org/6.1.3/running-tests/build-support.html)
