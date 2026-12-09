**Baseline:** Java 25, Maven 3.10.2, Gradle 9.9.3, JUnit 6.1.3 and maven-artifact-plugin 3.7.0 (the current releases,
checked on 2026-12-09).
**Prerequisites:** "Build tools: Maven and Gradle side by side, dependencies, scopes and the wrapper" and "Testing with
JUnit 6: test structure, lifecycle, assertions and parameterised tests".

## What you will learn

- Why a project is split into modules, and how one build builds them all in the right order.
- Maven: the parent POM (shared settings) against the aggregator POM (the list of modules), and how one POM can be
  both.
- Building part of a Maven multi-module project with `-pl` and `-am`, and the trap of building without `-am`.
- Gradle: `include` in `settings.gradle.kts`, `project(":core")` dependencies, and convention plugins in `buildSrc`.
- Pinning every plugin version, in Maven's `pluginManagement` and Gradle's `plugins {}` block.
- Reproducible builds: what they are, `project.build.outputTimestamp`, Gradle 9's reproducible archives, and how to
  check two builds really match.
- Checking the wrapper in a multi-module repository: the distribution checksum and the Gradle wrapper JAR.

Where this shows up: almost every service at work is several modules (a domain model, a persistence layer, a web
layer), and release pipelines and supply-chain checks expect the same commit to build the same bytes. Interviews ask
"what is the difference between a parent POM and an aggregator?", "what does `dependencyManagement` do?" and "what
makes a build reproducible?".

## Why modules

A module is a part of the project with its own build file and its own artifact. Splitting a project gives each part a
clear boundary: if `core` doesn't depend on `app`, nothing in `core` can call into `app` by mistake, and the compiler
enforces that. Modules can also be released or reused separately.

The example in this lesson has two modules:

- `core`: grading rules (`Grades.letter(91)` is `'A'`), with no dependencies except JUnit for its tests.
- `app`: a command-line program that depends on `core`.

```mermaid
flowchart TB
    accTitle: The grades build with Maven and with Gradle
    accDescr: In Maven, the root pom.xml is the parent that core and app inherit settings from, and the aggregator that lists them as modules. app depends on core, so the reactor builds the parent, then core, then app. In Gradle, settings.gradle.kts includes core and app, both apply the convention plugin from buildSrc, and app depends on project core.
    subgraph Maven
        P["pom.xml<br/>packaging pom<br/>parent and aggregator"]
        MC["core/pom.xml<br/>grades-core"]
        MA["app/pom.xml<br/>grades-app"]
        P -- "modules" --> MC
        P -- "modules" --> MA
        MC -. "parent" .-> P
        MA -. "parent" .-> P
        MA -- "depends on" --> MC
    end
    subgraph Gradle
        S["settings.gradle.kts<br/>include core, app"]
        B["buildSrc<br/>grades.java-conventions"]
        GC[":core"]
        GA[":app"]
        S --> GC
        S --> GA
        GC -. "applies" .-> B
        GA -. "applies" .-> B
        GA -- "implementation project core" --> GC
    end
```

## Maven: parent POMs and aggregator POMs

Maven's POM guide describes two separate ideas:

- **Inheritance.** A module names a parent in its `<parent>` element and inherits its settings. The guide lists what is
  merged: dependencies, developers and contributors, plugin lists, plugin executions with matching ids, plugin
  configuration, and resources. Every POM already inherits from the Super POM, Maven's default POM.
- **Aggregation.** A POM with `<packaging>pom</packaging>` lists modules in `<modules>`. A command run on it runs on
  each module too.

One POM is often both, as in the example: the root `pom.xml` lists `core` and `app` as modules, and both name it as
their parent. A module's `<relativePath>` defaults to `../pom.xml`, so a parent one directory up needs none. Maven
looks for the parent there first, then in the local repository, then in remote repositories.

Two parts of the parent keep the modules consistent:

- **`dependencyManagement`** fixes versions without adding dependencies. The example manages `grades-core` at
  `${project.version}` and imports JUnit's BOM, so neither module writes a version for either.
- **`pluginManagement`** fixes plugin versions for every module that uses those plugins.

### The reactor

Maven's part for multi-module builds is the reactor. It collects the modules, sorts them so that each module is built
after the modules it depends on, and builds them in that order. The guide notes that `dependencyManagement` and
`pluginManagement` do not change the order. For the example, `mvn package` starts with:

```text
[INFO] Reactor Build Order:
[INFO] 
[INFO] grades-parent                                                      [pom]
[INFO] grades-core                                                        [jar]
[INFO] grades-app                                                         [jar]
```

To build only part of the project:

| Option | Meaning |
|---|---|
| `-pl app` (`--projects`) | Build only these modules (a directory, or `:artifactId`) |
| `-am` (`--also-make`) | Also build the modules they depend on |
| `-amd` (`--also-make-dependents`) | Also build the modules that depend on them |
| `-rf app` (`--resume-from`) | Resume a failed build from this module |

`mvn -pl app -am package` builds the parent, `core` and `app`. Without `-am`, Maven looks for `grades-core` in the
local repository instead of building it. On a machine where it was never installed (JDK 25, Maven 3.10.2):

```text
[ERROR] Failed to execute goal on project grades-app: Could not resolve dependencies for project com.example.grades:grades-app:jar:1.0.0
[ERROR] dependency: com.example.grades:grades-core:jar:1.0.0 (compile)
```

If an older `mvn install` left a copy there, the same command succeeds, and `app` is compiled and tested against that
old copy of `core`, not your latest change.

## Gradle: multi-project builds

In Gradle, `settings.gradle.kts` lists the subprojects with `include("core", "app")`. A project path such as `:core`
maps to the directory `core` under the root. `gradle projects` shows the result:

```text
Root project 'grades'
+--- Project ':app'
\--- Project ':core'
```

A subproject depends on another with `implementation(project(":core"))`. Asking for `gradle :app:jar` compiles `core`
first:

```text
> Task :core:compileJava
> Task :app:compileJava
> Task :app:processResources NO-SOURCE
> Task :app:classes
> Task :app:jar
```

Shared settings (Java release, repositories, JUnit) go in a **convention plugin**. In this example it is a script
plugin in `buildSrc`, a directory Gradle builds before the rest of the build and puts on the classpath of every build
script. A file `buildSrc/src/main/kotlin/grades.java-conventions.gradle.kts` becomes a plugin with the id
`grades.java-conventions`, and each module applies it with `id("grades.java-conventions")`. Gradle's docs also show
the same idea as an included build named `build-logic`.

Gradle's docs advise against the older way, `subprojects {}` and `allprojects {}` blocks in the root build file: they
inject logic into a subproject that its own build file doesn't show, and couple projects at configuration time.

## Pin every plugin version

The Maven guide to configuring plugins says: "Always define the version of each plugin to guarantee build
reproducibility", and suggests a `pluginManagement` section, often in the parent POM. Maven 3.10.2 warns when a plugin
in a POM has no version (real output, after adding `maven-source-plugin` to `app/pom.xml` with no version):

```text
[WARNING] Some problems were encountered while building the effective model for com.example.grades:grades-app:jar:1.0.0
[WARNING] 'build.plugins.plugin.version' for org.apache.maven.plugins:maven-source-plugin is missing. @ line 28, column 15
[WARNING] 
[WARNING] It is highly recommended to fix these problems because they threaten the stability of your build.
```

Plugins bound by default (compiler, Surefire, jar and so on) get versions from Maven itself, so upgrading Maven can
change them. The example's parent pins all of them. For plugins, use the newest 3.x line: the 4.0.0 betas on Maven
Central list Maven 4 as a prerequisite in their POMs.

In Gradle, core plugins such as `java-library` and `application` come with Gradle and are applied without a version.
Every other plugin needs one, for example `id("com.gradleup.shadow") version "8.3.4"` from Gradle's docs. To set them
in one place, put the versions in a `plugins {}` block inside `pluginManagement {}` in `settings.gradle.kts`, or apply
them from a convention plugin.

## Reproducible builds

The definition from reproducible-builds.org: "A build is reproducible if given the same source code, build
environment and build instructions, any party can recreate bit-by-bit identical copies of all specified artifacts."
It lets anyone check that a published JAR really came from the source it claims to.

The usual thing that breaks it in Java is the timestamps inside JAR files (a JAR is a ZIP file, and every entry stores
a date). Turning that off is different in each tool:

- **Maven:** set `project.build.outputTimestamp`. Maven's guide says that from Maven 3.10.0 and 4.0.0-beta-5,
  reproducible mode is on by default (MNG-8258). With no property, Maven 3.10.2 used `1980-02-01T00:00:00Z`
  (`mvn help:evaluate -Dexpression=project.build.outputTimestamp`). Set it in the parent POM anyway, so the build
  stays reproducible when an older Maven runs it. `maven-release-plugin` 3.0.0-M1 and later update it at release time.
- **Gradle:** since Gradle 9.0.0, archive tasks (`Jar`, `Zip` and others) are reproducible by default: a fixed file
  order, fixed timestamps, and fixed permissions (0755 for directories, 0644 for files). The upgrade guide shows how
  to turn each one back off.

Real results, from building the example twice in a row (JDK 25 on the same machine):

```text
Maven, outputTimestamp 2026-12-01T00:00:00Z, two clean builds:
883965a00141d1752e0ef30df11e8c03b8d949c6636d06e8cb01606337fc0b55 *core/target/grades-core-1.0.0.jar
883965a00141d1752e0ef30df11e8c03b8d949c6636d06e8cb01606337fc0b55 *core/target/grades-core-1.0.0.jar

Maven, -Dproject.build.outputTimestamp=x (turned off), two clean builds:
30261f66ab8b365aab8cfb3ee051ab6bc6b4350de6221402d661eb31043a0068 *core/target/grades-core-1.0.0.jar
49551cb0c3516974079fd64c7f77e7edd5ed94f9fe4ceaed92d496856be05e22 *core/target/grades-core-1.0.0.jar

Gradle 9.9.3, defaults, two clean builds:
06a3a233a1ac94f8467547888f8ffbf75ca7037ff6da53ee771b724f275dcdfe *core/build/libs/core-1.0.0.jar
06a3a233a1ac94f8467547888f8ffbf75ca7037ff6da53ee771b724f275dcdfe *core/build/libs/core-1.0.0.jar
```

Maven's guide says any single non-numeric character, such as `x`, turns the mode off, which is why the middle pair
differs. With it on, `jar tvf` lists every entry in the JAR as `Tue Dec 01 00:00:00 2026`, the timestamp set in the POM.

Instead of comparing hashes by hand, the guide suggests `mvn clean install` and then
`mvn clean verify artifact:compare`, which rebuilds and compares against what was installed:

```text
[INFO] --- artifact:3.7.0:compare (default-cli) @ grades-core ---
[INFO] [Reproducible Builds] rebuild comparison result: 2 files match
...
[INFO] --- artifact:3.7.0:compare (default-cli) @ grades-app ---
[INFO] [Reproducible Builds] rebuild comparison result: 5 files match
```

On the last module, it compares the whole build: the three POMs and two JARs. `mvn artifact:check-buildplan` checks
whether any plugin in the build has a known reproducibility issue.

A match on one machine is a start, not proof. The guide says such a local test doesn't prove a third party can
reproduce the build, since the environment can leak in (user name, current directory). It also says the output
depends on the JDK's major version, so a rebuild needs the same major JDK.

## The wrapper in a multi-module build

One wrapper at the root builds every module: `./mvnw package` or `./gradlew build` from the root. "Build tools: Maven and Gradle side by side,
dependencies, scopes and the wrapper" covered `distributionSha256Sum`, which makes the wrapper refuse a changed tool download.

The Gradle wrapper also commits a binary, `gradle/wrapper/gradle-wrapper.jar`. Gradle's docs warn that a pull request
that "only upgrades the Gradle version" could replace it with a modified one. They give two checks: the Setup Gradle
GitHub Action validates it on every build (built in since v4), or you compare it with the published checksum. The
manual check, for the JAR from Gradle 9.9.3 (real output):

```text
$ cd gradle/wrapper
$ curl --location --output gradle-wrapper.jar.sha256 https://services.gradle.org/distributions/gradle-9.9.3-wrapper.jar.sha256
$ echo " gradle-wrapper.jar" >> gradle-wrapper.jar.sha256
$ sha256sum --check gradle-wrapper.jar.sha256
gradle-wrapper.jar: OK
```

After adding one byte to the JAR, the same check prints `gradle-wrapper.jar: FAILED` and
`sha256sum: WARNING: 1 computed checksum did NOT match`.

## Common mistakes

- Building one module with `-pl` but no `-am`, so it is built against an old copy of its dependency from the local
  repository.
- Writing `grades-core`'s version in every module instead of once, as `${project.version}`, in the parent's
  `dependencyManagement`.
- Plugins with no version, so the build changes when someone upgrades Maven. Read the warnings.
- Expecting `dependencyManagement` to add a dependency. It only sets the version; each module still declares what it
  uses.
- Gradle: shared logic in `subprojects {}` or `allprojects {}` instead of a convention plugin.
- Turning reproducibility off by overriding the timestamp, or by setting Gradle archive tasks back to file-system
  timestamps without a reason.
- Treating "two builds on my laptop match" as proof that a third party can reproduce the build.
- Approving a pull request that changes `gradle-wrapper.jar` without checking it.

## Worked example

A two-module project, built by Maven and by Gradle. Create the files in a `grades` folder.

Root `pom.xml`, the parent and aggregator:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0"
         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
  <modelVersion>4.0.0</modelVersion>

  <!-- Parent (shared settings) and aggregator (the list of modules) in one POM -->
  <groupId>com.example.grades</groupId>
  <artifactId>grades-parent</artifactId>
  <version>1.0.0</version>
  <packaging>pom</packaging>

  <modules>
    <module>core</module>
    <module>app</module>
  </modules>

  <properties>
    <maven.compiler.release>25</maven.compiler.release>
    <project.build.sourceEncoding>UTF-8</project.build.sourceEncoding>
    <!-- Fixed timestamp for every file in every JAR: reproducible builds -->
    <project.build.outputTimestamp>2026-12-01T00:00:00Z</project.build.outputTimestamp>
  </properties>

  <dependencyManagement>
    <dependencies>
      <dependency>
        <groupId>com.example.grades</groupId>
        <artifactId>grades-core</artifactId>
        <version>${project.version}</version>
      </dependency>
      <dependency>
        <groupId>org.junit</groupId>
        <artifactId>junit-bom</artifactId>
        <version>6.1.3</version>
        <type>pom</type>
        <scope>import</scope>
      </dependency>
    </dependencies>
  </dependencyManagement>

  <build>
    <pluginManagement>
      <plugins>
        <plugin>
          <artifactId>maven-clean-plugin</artifactId>
          <version>3.5.0</version>
        </plugin>
        <plugin>
          <artifactId>maven-resources-plugin</artifactId>
          <version>3.5.0</version>
        </plugin>
        <plugin>
          <artifactId>maven-compiler-plugin</artifactId>
          <version>3.16.0</version>
        </plugin>
        <plugin>
          <artifactId>maven-surefire-plugin</artifactId>
          <version>3.6.1</version>
        </plugin>
        <plugin>
          <artifactId>maven-jar-plugin</artifactId>
          <version>3.5.1</version>
        </plugin>
        <plugin>
          <artifactId>maven-install-plugin</artifactId>
          <version>3.2.0</version>
        </plugin>
        <plugin>
          <artifactId>maven-deploy-plugin</artifactId>
          <version>3.2.0</version>
        </plugin>
        <plugin>
          <artifactId>maven-artifact-plugin</artifactId>
          <version>3.7.0</version>
        </plugin>
      </plugins>
    </pluginManagement>
  </build>
</project>
```

`core/pom.xml`:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0"
         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
  <modelVersion>4.0.0</modelVersion>

  <parent>
    <groupId>com.example.grades</groupId>
    <artifactId>grades-parent</artifactId>
    <version>1.0.0</version>
  </parent>

  <artifactId>grades-core</artifactId>

  <dependencies>
    <dependency>
      <groupId>org.junit.jupiter</groupId>
      <artifactId>junit-jupiter</artifactId>
      <scope>test</scope>
    </dependency>
  </dependencies>
</project>
```

`app/pom.xml`. `grades-core` has no version here: the parent's `dependencyManagement` gives it one.

```xml
<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0"
         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
  <modelVersion>4.0.0</modelVersion>

  <parent>
    <groupId>com.example.grades</groupId>
    <artifactId>grades-parent</artifactId>
    <version>1.0.0</version>
  </parent>

  <artifactId>grades-app</artifactId>

  <dependencies>
    <dependency>
      <groupId>com.example.grades</groupId>
      <artifactId>grades-core</artifactId>
    </dependency>
    <dependency>
      <groupId>org.junit.jupiter</groupId>
      <artifactId>junit-jupiter</artifactId>
      <scope>test</scope>
    </dependency>
  </dependencies>
</project>
```

`core/src/main/java/com/example/grades/core/Grades.java`:

```java
package com.example.grades.core;

/** Turns a score from 0 to 100 into a letter grade. */
public final class Grades {
    private Grades() {
    }

    public static char letter(int score) {
        if (score < 0 || score > 100) {
            throw new IllegalArgumentException("score must be 0 to 100, was " + score);
        }
        if (score >= 90) return 'A';
        if (score >= 80) return 'B';
        if (score >= 70) return 'C';
        if (score >= 60) return 'D';
        return 'F';
    }
}
```

`core/src/test/java/com/example/grades/core/GradesTest.java`:

```java
package com.example.grades.core;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class GradesTest {
    @ParameterizedTest
    @CsvSource({"100, A", "90, A", "89, B", "70, C", "60, D", "59, F", "0, F"})
    void boundaries(int score, char expected) {
        assertEquals(expected, Grades.letter(score));
    }

    @Test
    void rejectsScoresOutsideTheRange() {
        assertThrows(IllegalArgumentException.class, () -> Grades.letter(101));
    }
}
```

`app/src/main/java/com/example/grades/app/Main.java`:

```java
package com.example.grades.app;

import com.example.grades.core.Grades;

public class Main {
    static String report(int... scores) {
        var out = new StringBuilder();
        for (int score : scores) {
            out.append(score).append(" -> ").append(Grades.letter(score)).append('\n');
        }
        return out.toString();
    }

    public static void main(String[] args) {
        int[] scores = new int[args.length];
        for (int i = 0; i < args.length; i++) {
            scores[i] = Integer.parseInt(args[i]);
        }
        System.out.print(report(scores));
    }
}
```

`app/src/test/java/com/example/grades/app/MainTest.java`:

```java
package com.example.grades.app;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;

class MainTest {
    @Test
    void reportUsesTheCoreModule() {
        assertEquals("91 -> A\n59 -> F\n", Main.report(91, 59));
    }
}
```

For Gradle, `settings.gradle.kts`:

```kotlin
rootProject.name = "grades"
include("core", "app")
```

`buildSrc/build.gradle.kts`, which lets `buildSrc` compile Kotlin DSL script plugins:

```kotlin
plugins {
    `kotlin-dsl`
}

repositories {
    gradlePluginPortal()
}
```

`buildSrc/src/main/kotlin/grades.java-conventions.gradle.kts`, the convention plugin:

```kotlin
// A convention plugin: every module that applies it gets these settings.
plugins {
    `java-library`
}

group = "com.example.grades"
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

`core/build.gradle.kts`:

```kotlin
plugins {
    id("grades.java-conventions")
}
```

`app/build.gradle.kts`:

```kotlin
plugins {
    id("grades.java-conventions")
    application
}

dependencies {
    implementation(project(":core"))
}

application {
    mainClass = "com.example.grades.app.Main"
}
```

From the `grades` folder, run `mvn package`. The end of the output (JDK 25, Maven 3.10.2):

```text
[INFO] Reactor Summary for grades-parent 1.0.0:
[INFO] 
[INFO] grades-parent ...................................... SUCCESS
[INFO] grades-core ........................................ SUCCESS
[INFO] grades-app ......................................... SUCCESS
[INFO] ------------------------------------------------------------------------
[INFO] BUILD SUCCESS
```

(The times after each `SUCCESS` are left out.) `core` ran 8 tests, one for each `@CsvSource` row plus the range test,
and `app` ran 1.

Then run `gradle build` (Gradle 9.9.3), which ends with `BUILD SUCCESSFUL`, and `gradle :app:run --args="91 72 59"`:

```text
91 -> A
72 -> C
59 -> F
```

What to notice:

- Only the root POM has versions for plugins, JUnit and `grades-core`. The modules say what they use, not which
  version.
- The Maven JARs are `grades-core-1.0.0.jar` (the artifactId); the Gradle JARs are `core-1.0.0.jar` (the project
  name).
- `core`'s build files don't mention `app`, so `Grades` cannot use anything from `app`.

## Practice and self-review

1. Run `mvn clean package` twice and compare `sha256sum core/target/grades-core-1.0.0.jar`. Then add
   `-Dproject.build.outputTimestamp=x` to both runs and compare again.
2. Run `mvn clean install`, change `Grades` so 90 is a `'B'`, and run `mvn -pl app package`. Do `app`'s tests notice?
   Now add `-am`.
3. Add a third module, `report`, that depends on `core`. Which order does the reactor print, and what does
   `mvn -pl core -amd package` build?
4. The Practice room exercise for this lesson asks you to split a project into modules and prove the build is
   reproducible.

Self-review: what is the difference between a parent POM and an aggregator POM, and why is the root POM here both?

## References

- [Maven: introduction to the POM (inheritance, aggregation, Super POM)](https://maven.apache.org/guides/introduction/introduction-to-the-pom.html)
- [Maven: guide to working with multiple modules (the reactor, -pl, -am, -amd)](https://maven.apache.org/guides/mini/guide-multiple-modules.html)
- [Maven 3.10.2 model reference (parent relativePath)](https://maven.apache.org/ref/3.10.2/maven-model/maven.html)
- [Maven: guide to configuring plug-ins (always define plugin versions)](https://maven.apache.org/guides/mini/guide-configuring-plugins.html)
- [Maven: introduction to the dependency mechanism (dependencyManagement, BOM import)](https://maven.apache.org/guides/introduction/introduction-to-dependency-mechanism.html)
- [Maven: guide to Reproducible Builds (outputTimestamp, artifact:compare)](https://maven.apache.org/guides/mini/guide-reproducible-builds.html)
- [Maven Artifact Plugin 3.7.0 (compare, check-buildplan)](https://maven.apache.org/plugins/maven-artifact-plugin/)
- [MNG-8258: activate Reproducible Builds by default](https://issues.apache.org/jira/browse/MNG-8258)
- [Gradle 9.9.3: structuring multi-project builds](https://docs.gradle.org/9.9.3/userguide/multi_project_builds.html)
- [Gradle 9.9.3: sharing build logic with buildSrc and convention plugins](https://docs.gradle.org/9.9.3/userguide/sharing_build_logic_between_subprojects.html)
- [Gradle 9.9.3: using plugins (core plugins, versions, pluginManagement)](https://docs.gradle.org/9.9.3/userguide/plugins_intermediate.html)
- [Gradle 9.9.3: reproducible archives](https://docs.gradle.org/9.9.3/userguide/working_with_files.html#sec:reproducible_archives)
- [Gradle 9.9.3: upgrading to Gradle 9 (archives reproducible by default)](https://docs.gradle.org/9.9.3/userguide/upgrading_major_version_9.html)
- [Gradle 9.9.3: the Gradle Wrapper (verifying the wrapper JAR)](https://docs.gradle.org/9.9.3/userguide/gradle_wrapper.html)
- [Reproducible Builds: definitions](https://reproducible-builds.org/docs/definition/)
