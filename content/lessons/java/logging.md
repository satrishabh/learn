**Baseline:** Java 25, SLF4J 2.0.20 and Logback 1.6.8 (the current stable releases, checked on 2026-12-09).
**Prerequisites:** "Debugging: stack traces, helpful NullPointerException messages, the debugger and thread dumps" and
"Build tools: Maven and Gradle side by side, dependencies, scopes and the wrapper".

## What you will learn

- Why programs log instead of calling `System.out.println`, and what a log level is.
- The JDK's own logging: `System.Logger` (since Java 9, JEP 264) and `java.util.logging`, and their defaults.
- SLF4J and Logback, what most Java projects use: a facade and an implementation, configured in `logback.xml`.
- Parameterised messages, and what they do and don't save when a level is off.
- The MDC, which adds the same context (a learner or request id) to every line.
- How to log an exception so its stack trace is kept, and what never to log.

Where this shows up: logs are the first thing you read in an incident, and the debugger usually isn't an option on a
production server. Interviews ask "why SLF4J?", "what does `{}` do?" and "what is the MDC?".

## Why a logging library

`System.out.println` writes one fixed thing to one place. A logging library adds:

- **Levels.** Each message has a severity, and configuration decides which levels are written, per package or class,
  without changing the code.
- **Destinations and format.** The same messages can go to the console, a file or a log collector, with the time,
  thread and logger name added by a pattern.
- **Context.** The logger's name says where a message came from, and the MDC can add who it was for.

The usual levels, from most to least severe:

| Level | Use it for |
|---|---|
| ERROR | An operation failed and needs attention |
| WARN (WARNING) | Something unexpected that the program handled |
| INFO | Normal events worth a record: started, enrolled, finished |
| DEBUG | Detail for developers while finding a problem |
| TRACE | Even finer detail, such as every step of a loop |

Enabling a level also enables every level above it. Production systems usually run at INFO, and turn on DEBUG for
one package while investigating.

## The JDK's logging: System.Logger and java.util.logging

Since Java 9, `System.Logger` (JEP 264) is a small logging API in `java.base`. Its levels are `ALL`, `TRACE`, `DEBUG`,
`INFO`, `WARNING`, `ERROR` and `OFF`. Messages use `MessageFormat` placeholders: `{0}`, `{1}` and so on.

By default its backend is `java.util.logging` (JUL), the JDK's older logging library, whenever the `java.logging`
module is present. A library can plug in another backend through the `System.LoggerFinder` service. The `System.Logger`
levels map to JUL levels: `TRACE` to `FINER`, `DEBUG` to `FINE`, `INFO` to `INFO`, `WARNING` to `WARNING` and `ERROR`
to `SEVERE`.

The JDK's default JUL configuration, `conf/logging.properties` in the JDK directory, sets the root level to `INFO`
and sends records to a `ConsoleHandler`, which writes to `System.err` with `SimpleFormatter`:

```java
import java.lang.System.Logger;
import java.lang.System.Logger.Level;

public class PlatformLogging {
    public static void main(String[] args) {
        // One line per record: level, logger name, message (the default format also prints the date and time)
        System.setProperty("java.util.logging.SimpleFormatter.format", "%4$s %3$s: %5$s%n");
        Logger log = System.getLogger("com.example.catalog");

        log.log(Level.INFO, "lessons loaded: {0}", 42);
        log.log(Level.DEBUG, "not printed: DEBUG maps to FINE, below the default INFO");
        log.log(Level.WARNING, "slow start: {0} ms", 1250);
        System.out.println("DEBUG enabled? " + log.isLoggable(Level.DEBUG));
    }
}
```

Output (JDK 25; the two log lines are on standard error):

```text
INFO com.example.catalog: lessons loaded: 42
WARNING com.example.catalog: slow start: 1,250 ms
DEBUG enabled? false
```

`1250` became `1,250`: `MessageFormat` formats a number with `NumberFormat.getInstance(getLocale())`, so the output
depends on the locale. Pass `String.valueOf(n)` when a number must stay plain, such as an id.

`System.Logger` suits the JDK and small libraries that don't want a dependency. Applications usually choose SLF4J.

## SLF4J and Logback

**SLF4J** (Simple Logging Facade for Java) is an API: your code calls `org.slf4j.Logger`. **Logback** is one
implementation of it, and it does the actual writing. Since SLF4J 2.0, the API finds its implementation, called a
provider, with Java's `ServiceLoader`. Libraries log through SLF4J and let the application pick the implementation.
Spring Boot's starters use Logback by default.

```mermaid
flowchart LR
    accTitle: SLF4J and Logback
    accDescr: Your code and your libraries call the SLF4J API. SLF4J finds a provider with ServiceLoader; here that is Logback. Logback checks the logger's level, adds MDC values, formats the event with the pattern from logback.xml, and an appender writes it to the console or a file.
    A["your code<br/>LoggerFactory.getLogger(...)"] --> B["SLF4J API<br/>slf4j-api"]
    L["libraries"] --> B
    B -->|"ServiceLoader finds a provider"| C["Logback<br/>logback-classic"]
    C --> D{"level enabled<br/>for this logger?"}
    D -->|no| X["dropped"]
    D -->|yes| E["encoder pattern<br/>from logback.xml"]
    E --> F["appender:<br/>console, file ..."]
```

With no provider on the classpath, SLF4J logs nothing and warns once (real output, with only `slf4j-api` on the
classpath):

```text
SLF4J(W): No SLF4J providers were found.
SLF4J(W): Defaulting to no-operation (NOP) logger implementation
SLF4J(W): See https://www.slf4j.org/codes.html#noProviders for further details.
```

That's why the worked example's `pom.xml` puts `slf4j-api` in compile scope (the code uses it) and `logback-classic`
in runtime scope (only the running program needs it).

### Configuring Logback

Logback looks for its configuration in this order: the file named by the `logback.configurationFile` system property,
then `logback-test.xml` on the classpath, then `logback.xml`. With none of them, it falls back to a basic console
setup. Logback's manual suggests `src/test/resources/logback-test.xml` for tests, since Maven keeps it out of the
built JAR.

A configuration has three parts:

- **Appenders** write events somewhere (`ConsoleAppender`, `FileAppender` and others), and an **encoder** turns each
  event into text with a **pattern**. `%-5level` is the level padded to 5 characters, `%logger{0}` the class name
  without its package, `%X{learner:-none}` the MDC value for `learner` (or `none`), `%msg` the message and `%n` a line
  break.
- **Loggers** are named after classes, and the names form a hierarchy: `com.example.enrol.Payments` is under
  `com.example.enrol`. A logger without a level of its own inherits the nearest one above it; the root logger is at
  the top.
- **The root logger** gets the appenders, and child loggers send their events to it.

### Parameterised messages and their cost

```java
log.debug("enrolled " + learner + " in " + course);    // builds the string even when DEBUG is off
log.debug("enrolled {} in {}", learner, course);       // fills in {} only if DEBUG is on
```

SLF4J's FAQ explains the first form: the string is built "regardless of whether the message will be logged or not".
With `{}`, the formatting is skipped when the level is off.

But the **arguments** are still evaluated: `log.debug("state: {}", summary())` calls `summary()` before `debug`
decides anything. For an expensive argument, either check `log.isDebugEnabled()` first, or use SLF4J 2.0's fluent API
with a supplier: `log.atDebug().addArgument(() -> summary()).log("state: {}")`. In the worked example, the `{}` form
called `summary()` 4 times with DEBUG off, and the supplier form never called it.

### Logging an exception

Pass the exception as the **last** argument, after the values for the `{}` placeholders:

```java
log.error("enrolment in {} failed", course, e);
```

SLF4J's FAQ: when the last argument is an exception, it is treated as the throwable, and its stack trace is printed;
anywhere else it is a plain object, and the stack trace is lost. `log.error("failed: " + e)` loses it too, because it
only prints `e.toString()`.

Log an exception once, where it is handled. Logging it and then rethrowing makes every layer print the same failure.

### The MDC: context on every line

`MDC.put("learner", "asha")` adds a value that every log line on the current thread can print, through `%X{learner}`
in the pattern. Logback's manual says the MDC is managed per thread, and that a child thread does not inherit its
parent's values. Remove the value when the work is done (`MDC.remove`, in a `finally` block): threads in a pool are
reused, and the next task would print the old value.

## What not to log

- Passwords, tokens, API keys, full card numbers, or other secrets. A log file is read by more people and kept longer
  than the data it describes.
- Personal data beyond what the purpose needs; log an id instead of a name or an email address.
- The same event at several layers.
- Messages without context: "failed" with no id, input or cause.

## Common mistakes

- `System.out.println` in application code, which can't be filtered or redirected.
- String concatenation in log calls, and expensive arguments for a disabled level.
- The exception passed before the placeholder values, or as `e.getMessage()`, so the stack trace is lost.
- Two SLF4J providers on the classpath, or none, so the output isn't what you configured.
- `MDC.put` without `MDC.remove`, so a pooled thread carries the old value into the next task.
- Logging secrets, and logging an exception at every layer it passes through.

## Worked example

A Maven project that enrols learners on a course and logs with SLF4J and Logback. `mvn package` copies the runtime
dependencies to `target/lib` and writes their names into the JAR's manifest, so `java -jar` can run it.

`pom.xml`:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0"
         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
  <modelVersion>4.0.0</modelVersion>
  <groupId>com.example</groupId>
  <artifactId>enrol</artifactId>
  <version>1.0.0</version>

  <properties>
    <maven.compiler.release>25</maven.compiler.release>
    <project.build.sourceEncoding>UTF-8</project.build.sourceEncoding>
  </properties>

  <dependencies>
    <!-- The code compiles against the SLF4J API only -->
    <dependency>
      <groupId>org.slf4j</groupId>
      <artifactId>slf4j-api</artifactId>
      <version>2.0.20</version>
    </dependency>
    <!-- Logback is the implementation, needed only at runtime -->
    <dependency>
      <groupId>ch.qos.logback</groupId>
      <artifactId>logback-classic</artifactId>
      <version>1.6.8</version>
      <scope>runtime</scope>
    </dependency>
  </dependencies>

  <build>
    <plugins>
      <!-- Copy the runtime dependencies to target/lib ... -->
      <plugin>
        <artifactId>maven-dependency-plugin</artifactId>
        <version>3.11.0</version>
        <executions>
          <execution>
            <phase>package</phase>
            <goals>
              <goal>copy-dependencies</goal>
            </goals>
            <configuration>
              <includeScope>runtime</includeScope>
              <outputDirectory>${project.build.directory}/lib</outputDirectory>
            </configuration>
          </execution>
        </executions>
      </plugin>
      <!-- ... and list them in the JAR's manifest, so java -jar finds them -->
      <plugin>
        <artifactId>maven-jar-plugin</artifactId>
        <version>3.5.1</version>
        <configuration>
          <archive>
            <manifest>
              <mainClass>com.example.enrol.Enrolments</mainClass>
              <addClasspath>true</addClasspath>
              <classpathPrefix>lib/</classpathPrefix>
            </manifest>
          </archive>
        </configuration>
      </plugin>
    </plugins>
  </build>
</project>
```

`src/main/resources/logback.xml`:

```xml
<configuration>
  <appender name="CONSOLE" class="ch.qos.logback.core.ConsoleAppender">
    <encoder>
      <!-- level, short logger name, the learner from the MDC, the message -->
      <pattern>%-5level %logger{0} [learner=%X{learner:-none}] %msg%n</pattern>
    </encoder>
  </appender>

  <!-- Payments logs only WARN and above; everything else inherits INFO from root -->
  <logger name="com.example.enrol.Payments" level="WARN"/>

  <root level="INFO">
    <appender-ref ref="CONSOLE"/>
  </root>
</configuration>
```

`src/main/java/com/example/enrol/Payments.java`:

```java
package com.example.enrol;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

class Payments {
    private static final Logger log = LoggerFactory.getLogger(Payments.class);

    static void charge(String learner, int rupees) {
        log.info("charging {} rupees", rupees);            // below this logger's WARN level: not logged
        if (learner.isBlank()) {
            throw new IllegalStateException("no learner to charge");
        }
        if (rupees > 400) {
            log.warn("large charge of {} rupees", rupees);
        }
    }
}
```

`src/main/java/com/example/enrol/Enrolments.java`:

```java
package com.example.enrol;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;

public class Enrolments {
    private static final Logger log = LoggerFactory.getLogger(Enrolments.class);

    static int seatsLeft = 2;
    static int summaries = 0;

    static String summary() {                              // stands in for something expensive to build
        summaries++;
        return "seatsLeft=" + seatsLeft;
    }

    static void enrol(String learner, String course) {
        MDC.put("learner", learner);                        // every log line on this thread gets the learner
        try {
            log.debug("state before: {}", summary());       // DEBUG is off, but summary() still runs
            log.atDebug().addArgument(Enrolments::summary).log("state before: {}");   // supplier: not called
            if (seatsLeft == 0) {
                log.warn("{} is full", course);
                return;
            }
            Payments.charge(learner, 499);
            seatsLeft--;
            log.info("enrolled in {}; seats left: {}", course, seatsLeft);
        } catch (IllegalStateException e) {
            log.error("enrolment in {} failed", course, e);  // exception last: its stack trace is printed
        } finally {
            MDC.remove("learner");
        }
    }

    public static void main(String[] args) {
        enrol("asha", "java-basics");
        enrol(" ", "java-basics");
        enrol("ravi", "java-basics");
        enrol("meera", "java-basics");
        log.info("summary() ran {} times", summaries);
    }
}
```

Run `mvn package`, then `java -jar target/enrol-1.0.0.jar`. The output (JDK 25, Maven 3.10.2):

```text
WARN  Payments [learner=asha] large charge of 499 rupees
INFO  Enrolments [learner=asha] enrolled in java-basics; seats left: 1
ERROR Enrolments [learner= ] enrolment in java-basics failed
java.lang.IllegalStateException: no learner to charge
	at com.example.enrol.Payments.charge(Payments.java:12)
	at com.example.enrol.Enrolments.enrol(Enrolments.java:27)
	at com.example.enrol.Enrolments.main(Enrolments.java:39)
WARN  Payments [learner=ravi] large charge of 499 rupees
INFO  Enrolments [learner=ravi] enrolled in java-basics; seats left: 0
WARN  Enrolments [learner=meera] java-basics is full
INFO  Enrolments [learner=none] summary() ran 4 times
```

What to notice:

- **No DEBUG lines**, and no `charging 499 rupees`: the root logger is at INFO, and `Payments` is at WARN.
- **Every line names the learner** from the MDC. The last line runs after `MDC.remove`, so it prints `none`.
- **The ERROR line is followed by the stack trace**, because the exception was the last argument.
- **`summary() ran 4 times`:** once per enrolment, by the `{}` form, even though DEBUG is off. The supplier in the
  fluent form was never called.

## Practice and self-review

1. Set `com.example.enrol` to `DEBUG` in `logback.xml`. Which new lines appear, and how many times does `summary()`
   run now?
2. Change the error call to `log.error("enrolment in {} failed: {}", e, course)`. What happens to the stack trace?
3. Add a `FileAppender` that writes WARN and above to `logs/enrol.log`, and keep the console at INFO.
4. The Practice room exercise for this lesson asks you to add logging to a small service and justify each level.

Self-review: why does a library depend only on `slf4j-api` and not on Logback?

## References

- [System.Logger (JDK 25 API): levels and MessageFormat messages](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/System.Logger.html)
- [System.Logger.Level (JDK 25 API): the mapping to java.util.logging levels](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/System.Logger.Level.html)
- [System.LoggerFinder (JDK 25 API): java.util.logging as the default backend](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/System.LoggerFinder.html)
- [JEP 264: Platform Logging API and Service (JDK 9)](https://openjdk.org/jeps/264)
- [java.util.logging.Level (JDK 25 API)](https://docs.oracle.com/en/java/javase/25/docs/api/java.logging/java/util/logging/Level.html)
- [ConsoleHandler (JDK 25 API): writes to System.err](https://docs.oracle.com/en/java/javase/25/docs/api/java.logging/java/util/logging/ConsoleHandler.html)
- [SimpleFormatter (JDK 25 API): the format property](https://docs.oracle.com/en/java/javase/25/docs/api/java.logging/java/util/logging/SimpleFormatter.html)
- [MessageFormat (JDK 25 API): numbers formatted for the locale](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/text/MessageFormat.html)
- [SLF4J manual: providers, ServiceLoader and the fluent API](https://www.slf4j.org/manual.html)
- [SLF4J FAQ: parameterised logging and exceptions as the last argument](https://www.slf4j.org/faq.html)
- [SLF4J LoggingEventBuilder: addArgument with a Supplier](https://www.slf4j.org/apidocs/org/slf4j/spi/LoggingEventBuilder.html)
- [Logback dependencies: 1.6.x needs JDK 11 and SLF4J 2.0](https://logback.qos.ch/dependencies.html)
- [Logback manual: configuration (lookup order, logback-test.xml)](https://logback.qos.ch/manual/configuration.html)
- [Logback manual: architecture (logger hierarchy, effective level, additivity)](https://logback.qos.ch/manual/architecture.html)
- [Logback manual: layouts (conversion words such as %logger and %X)](https://logback.qos.ch/manual/layouts.html)
- [Logback manual: MDC (per thread, not inherited by child threads)](https://logback.qos.ch/manual/mdc.html)
- [Spring Boot: logging (Logback by default with the starters)](https://docs.spring.io/spring-boot/reference/features/logging.html)
