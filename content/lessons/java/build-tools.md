**Baseline:** Java 21, Maven 3.9, JUnit 6.1. **Prerequisites:** "JDK setup and basics". You can compile and run one Java file.

## What you will learn
You will learn what a build tool does, set up a small Maven project with a JUnit test, and run it with one command.

## Why you need a build tool
A real project has many source files, libraries, tests and a packaged artifact. A build tool describes all of that in a file kept in version control, so every developer and the CI server build the same way. It downloads dependencies from Maven Central, compiles, tests and packages a JAR.

Maven uses a declarative `pom.xml` and a fixed lifecycle. Gradle uses a Kotlin or Groovy script and is more flexible. Both expect `src/main/java` for code and `src/test/java` for tests. Commit the wrapper (`mvnw` or `gradlew`) so everyone runs the same tool version.

## The lifecycle and test scope
Maven runs phases in order: `validate`, `compile`, `test`, `package`, `verify`, `install`. Asking for a phase runs every phase before it, so `mvn package` tests before it builds the JAR, and a failing test stops the build.

A `test` scope dependency such as JUnit is on the test classpath only and does not ship with your application. JUnit Jupiter is the standard test API; JUnit 6 keeps the API that JUnit 5 introduced. AssertJ adds readable assertions, and Testcontainers runs real databases in Docker for integration tests.

## Worked example
Create this layout:

```text
slugs/
  pom.xml
  src/main/java/com/example/Slug.java
  src/test/java/com/example/SlugTest.java
```

`pom.xml`:

```xml
<project xmlns="http://maven.apache.org/POM/4.0.0">
  <modelVersion>4.0.0</modelVersion>
  <groupId>com.example</groupId>
  <artifactId>slugs</artifactId>
  <version>1.0.0</version>

  <properties>
    <maven.compiler.release>21</maven.compiler.release>
    <project.build.sourceEncoding>UTF-8</project.build.sourceEncoding>
  </properties>

  <dependencies>
    <dependency>
      <groupId>org.junit.jupiter</groupId>
      <artifactId>junit-jupiter</artifactId>
      <version>6.1.3</version>
      <scope>test</scope>
    </dependency>
  </dependencies>
</project>
```

`Slug.java`:

```java
package com.example;

public final class Slug {
    public static String of(String title) {
        return title.trim().toLowerCase().replaceAll("[^a-z0-9]+", "-");
    }
}
```

`SlugTest.java`:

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
    void trimsOuterWhitespace() {
        assertEquals("java", Slug.of("  Java "));
    }
}
```

From the `slugs` folder, run `mvn test`. The first run needs network access to download plugins. Expected lines near the end:

```text
[INFO] Tests run: 2, Failures: 0, Errors: 0, Skipped: 0
[INFO] BUILD SUCCESS
```

`mvn package` then writes `target/slugs-1.0.0.jar`.

## Practice and self-review
- Break `Slug.of`, run `mvn package`, and confirm no JAR is built.
- What does `Slug.of("Hello, World!")` return? Fix the trailing hyphen and test it.
- Why should JUnit not ship with your application?

## References
- [Maven getting started](https://maven.apache.org/guides/getting-started/index.html)
- [JUnit user guide](https://docs.junit.org/)
