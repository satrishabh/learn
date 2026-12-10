**Baseline:** Spring Boot 4.2.0 (Spring Framework 7.1.0) on Java 25; the example also runs on Java 21.
**Prerequisites:** "Bootstrap a project" and "Auto-configuration" in this topic, and "Configuration, profiles,
properties and the Environment" in the Spring Core topic.

## What you will learn
- Bind a group of settings to a record with `@ConfigurationProperties`, with defaults and nested groups.
- Validate settings at start-up, so a bad value stops the application instead of surfacing later.
- How relaxed binding maps `max-per-day`, `maxPerDay` and `LEARN_REMINDERS_MAXPERDAY` to the same property.
- Where Spring Boot looks for config data files, in what order, and how profile documents and imports fit in.

## Why typed configuration
`@Value("${learn.reminders.max-per-day}")` works for one value. Once a feature has five related settings, those
strings spread across classes, nothing checks them together, and your IDE can't offer completion. A
`@ConfigurationProperties` class puts the group in one type. The Spring Boot docs compare the two:

| Feature | `@ConfigurationProperties` | `@Value` |
|---|---|---|
| Relaxed binding | Yes | Limited |
| Metadata support (IDE completion) | Yes | No |
| SpEL evaluation | No | Yes |

The Learn platform's study reminders are a good fit: a sender address, an interval, a daily limit, channels and
quiet hours, all under `learn.reminders`.

## Binding to a record
A record with one constructor is bound through that constructor; the docs say a record needs `@ConstructorBinding`
only if it has more than one. Each component maps to a property: `maxPerDay` to `learn.reminders.max-per-day`, and
the nested record `QuietHours` to `learn.reminders.quiet-hours.*`.

- **Defaults.** `@DefaultValue("30m")` supplies the value when the property is missing. A nested record with no
  properties set is `null`; an empty `@DefaultValue` on it creates it with its own defaults instead.
- **Conversion.** Spring Boot converts strings to the component type. For `Duration`, `30s`, `30m` and `2h` work, and
  so does ISO-8601 (`PT30S`). A plain number uses the default unit, milliseconds, unless the component has
  `@DurationUnit`. `DataSize` works the same way, with bytes as the default and `@DataSizeUnit` to change it.
- **Registration.** A constructor-bound class can't be a `@Component`: the docs say constructor binding doesn't
  work with beans created by the regular Spring mechanisms. Register it with `@ConfigurationPropertiesScan` on the
  application class, or list it in `@EnableConfigurationProperties`. The scan skips classes annotated with
  `@Component`.

## Validation
Add `@Validated` to the class and Jakarta Bean Validation constraints to its components. The docs require a
JSR-303 implementation on the class path. `spring-boot-starter-validation` provides one: in 4.2.0 it brings
Hibernate Validator 9.1.6.Final. Constraints on a nested record are checked only if the component that holds it is
annotated with `@Valid`. A failed check stops start-up and names the property, its value, where it came from and
the reason.

## Relaxed binding and environment variables
The docs recommend lower-case kebab case in `.properties` and YAML files, such as `max-per-day`. The binder also
accepts `maxPerDay` and `max_per_day`. For environment variables, the rules are:
1. Replace dots with underscores.
2. Remove dashes.
3. Convert to upper case.

So `learn.reminders.max-per-day` becomes `LEARN_REMINDERS_MAXPERDAY`. For a list, the docs put the index between
underscores: `my.service[0].other` becomes `MY_SERVICE_0_OTHER`. In this lesson's project,
`LEARN_REMINDERS_CHANNELS_0=sms` set the channel list to `[sms]`.

If you do use `@Value`, the docs recommend the canonical kebab-case form, such as
`${learn.reminders.max-per-day}`, which also picks up `maxPerDay` in files.

Lists aren't merged across sources. When a list is set in several places, the docs say only the one with the
highest priority is used.

## Config data files and their order
Spring Boot looks for `application.properties` and `application.yml` in these locations. Values from later
locations override earlier ones:
1. The class path root.
2. The class path `/config` package.
3. The current directory.
4. The `config/` subdirectory of the current directory.
5. Immediate child directories of `config/`.

Profile-specific files such as `application-prod.yml` are loaded from the same locations and override the plain
ones. The docs give this order for config data, later winning:
1. `application.yml` packaged inside your jar.
2. Profile-specific files packaged inside your jar.
3. `application.yml` outside the jar.
4. Profile-specific files outside the jar.

With several active profiles, the last one wins. If `.properties` and `.yml` files sit in the same location,
`.properties` takes precedence.

```mermaid
flowchart LR
  A["application.yml<br/>(class path)"] --> B["application-prod.yml<br/>or a prod document"]
  B --> C["Files next to the jar<br/>and in ./config"]
  C --> D["Environment variables"]
  D --> E["Java system properties"]
  E --> F["Command-line arguments"]
  F --> G["Bind to ReminderProperties"]
  G --> H{"@Validated<br/>constraints hold?"}
  H -->|"yes"| I["Bean ready"]
  H -->|"no"| J["APPLICATION FAILED TO START"]
```

Each source to the right overrides the ones to its left. More controls:
- **One file, several documents.** In YAML, `---` starts a new document, and in `.properties` a `#---` or `!---`
  line does. A document with `spring.config.activate.on-profile: prod` applies only when that profile is active.
- **Imports.** `spring.config.import` loads another file. Without the `optional:` prefix a missing file stops
  start-up with `ConfigDataLocationNotFoundException`:

  ```yaml
  spring:
    config:
      import: "optional:file:./learn-local.yml"
  ```
- **Changing the locations.** `spring.config.location` replaces the default locations, and
  `spring.config.additional-location` adds to them.

## IDE completion with the metadata processor
Add `spring-boot-configuration-processor` to the compiler plugin's annotation processor paths (the docs require
`maven-compiler-plugin` 3.12.0 or later):

```xml
<plugin>
  <groupId>org.apache.maven.plugins</groupId>
  <artifactId>maven-compiler-plugin</artifactId>
  <configuration>
    <annotationProcessorPaths>
      <path>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-configuration-processor</artifactId>
      </path>
    </annotationProcessorPaths>
  </configuration>
</plugin>
```

In this lesson's project, the build then wrote `target/classes/META-INF/spring-configuration-metadata.json` with
an entry per property, for example `learn.reminders.max-per-day` of type `java.lang.Integer` with default value 3.
IDEs read that file to complete and check your YAML.

## Common mistakes
- **A plain number for a `Duration`.** `interval: 30` is 30 milliseconds. Write `30s` or `30m`.
- **`@Component` on a constructor-bound properties record.** Register it with `@ConfigurationPropertiesScan` or
  `@EnableConfigurationProperties` instead.
- **Expecting nested constraints to run without `@Valid`.** Without it, `quiet-hours.from: 25` starts fine.
- **Expecting a profile's list to add to the base list.** It replaces it, so repeat the items you want to keep.
- **An import without `optional:` for a file that exists only on some machines.** Start-up fails where it's missing.
- **Secrets in `application.yml`.** Pass them in as environment variables or from a file outside the repository.

## Worked example
The reminders settings, bound to a record, validated at start-up and overridden from four places. Generate a
project with `spring-boot-starter-validation` (it includes the core starter) and `spring-boot-starter-test`.

`src/main/java/com/example/learn/ReminderProperties.java`:

```java
package com.example.learn;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import java.time.Duration;
import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;
import org.springframework.validation.annotation.Validated;

@ConfigurationProperties("learn.reminders")
@Validated
public record ReminderProperties(
        @DefaultValue("true") boolean enabled,
        @NotBlank String sender,
        @DefaultValue("30m") Duration interval,
        @DefaultValue("3") @Min(1) @Max(10) int maxPerDay,
        List<String> channels,
        @Valid @DefaultValue QuietHours quietHours) {

    public record QuietHours(
            @DefaultValue("22") @Min(0) @Max(23) int from,
            @DefaultValue("7") @Min(0) @Max(23) int to) {
    }
}
```

`src/main/resources/application.yml`, with a second document for the `prod` profile:

```yaml
learn:
  reminders:
    sender: reminders@learn.example
    interval: 45m
    channels:
      - email
---
spring:
  config:
    activate:
      on-profile: prod
learn:
  reminders:
    interval: 2h
    channels:
      - email
      - push
```

`src/main/java/com/example/learn/LearnApplication.java` registers the record and prints what was bound:

```java
package com.example.learn;

import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;
import org.springframework.context.annotation.Bean;

@SpringBootApplication
@ConfigurationPropertiesScan
public class LearnApplication {

    public static void main(String[] args) {
        SpringApplication.run(LearnApplication.class, args);
    }

    @Bean
    ApplicationRunner showReminders(ReminderProperties reminders) {
        return args -> System.out.printf("every %s, at most %d a day, via %s, quiet %02d:00-%02d:00, from %s%n",
                reminders.interval(), reminders.maxPerDay(), reminders.channels(),
                reminders.quietHours().from(), reminders.quietHours().to(), reminders.sender());
    }
}
```

Build with `./mvnw package`, then start the jar four times. The fourth start turns logging back on at `error`
level with a bare message pattern, so the start-up failure report shows without timestamps:

```bash
APP="java -jar target/learn-0.0.1-SNAPSHOT.jar --spring.main.banner-mode=off"
echo "# defaults from application.yml"
$APP --logging.level.root=off
echo "# prod profile"
$APP --logging.level.root=off --spring.profiles.active=prod
echo "# an environment variable and a command-line argument"
LEARN_REMINDERS_MAXPERDAY=5 $APP --logging.level.root=off --learn.reminders.interval=90s
echo "# a value the validation rejects"
$APP --logging.level.root=error --logging.pattern.console=%m%n --learn.reminders.max-per-day=50
echo "exit code: $?"
```

Output on Java 25 (Java 21 prints the same):

```text
# defaults from application.yml
every PT45M, at most 3 a day, via [email], quiet 22:00-07:00, from reminders@learn.example
# prod profile
every PT2H, at most 3 a day, via [email, push], quiet 22:00-07:00, from reminders@learn.example
# an environment variable and a command-line argument
every PT1M30S, at most 5 a day, via [email], quiet 22:00-07:00, from reminders@learn.example
# a value the validation rejects


***************************
APPLICATION FAILED TO START
***************************

Description:

Binding to target com.example.learn.ReminderProperties failed:

    Property: learn.reminders.maxPerDay
    Value: "50"
    Origin: "learn.reminders.max-per-day" from property source "commandLineArgs"
    Reason: must be less than or equal to 10


Action:

Update your application's configuration

exit code: 1
```

What happened:
- The first start uses `application.yml` and the record's defaults for the limit and quiet hours.
- The `prod` document changes the interval and replaces the channel list.
- `LEARN_REMINDERS_MAXPERDAY` sets `max-per-day` through relaxed binding, and the command line sets the interval.
- `max-per-day=50` breaks `@Max(10)`. The report names the property, the value, its origin and the reason, and
  the process exits with status 1.

Settings deserve tests too. `ApplicationContextRunner` starts a small context with only the properties record,
`src/test/java/com/example/learn/ReminderPropertiesTest.java`:

```java
package com.example.learn;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import org.junit.jupiter.api.Test;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

class ReminderPropertiesTest {

    @EnableConfigurationProperties(ReminderProperties.class)
    static class Config {
    }

    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withUserConfiguration(Config.class)
            .withPropertyValues("learn.reminders.sender=reminders@learn.example");

    @Test
    void bindsKebabCaseAndKeepsDefaults() {
        runner.withPropertyValues("learn.reminders.max-per-day=4").run(context -> {
            ReminderProperties reminders = context.getBean(ReminderProperties.class);
            assertThat(reminders.maxPerDay()).isEqualTo(4);
            assertThat(reminders.interval()).isEqualTo(Duration.ofMinutes(30));
            assertThat(reminders.quietHours().from()).isEqualTo(22);
        });
    }

    @Test
    void rejectsAnInvalidValueAtStartUp() {
        runner.withPropertyValues("learn.reminders.max-per-day=50").run(context -> {
            assertThat(context).hasFailed();
            assertThat(context.getStartupFailure())
                    .rootCause().hasMessageContaining("must be less than or equal to 10");
        });
    }

    @Test
    void rejectsAMissingSender() {
        new ApplicationContextRunner().withUserConfiguration(Config.class).run(context ->
                assertThat(context.getStartupFailure()).rootCause().hasMessageContaining("must not be blank"));
    }
}
```

`./mvnw test` reports `Tests run: 3, Failures: 0, Errors: 0, Skipped: 0` on Java 25 and 21.

**In real projects and interviews:** every service has settings like these, and "`@Value` or
`@ConfigurationProperties`?", "which value wins?" and "how do you keep per-environment settings and secrets apart?"
are common interview questions. Failing fast on a bad value at start-up is far cheaper than finding it in
production.

## Practice and self-review
- Remove `@Valid` from `quietHours`, start with `--learn.reminders.quiet-hours.from=25`, and explain the output.
- Add a `prod` list with only `push`. What does the second start print, and why isn't `email` there?
- Set `LEARN_REMINDERS_CHANNELS_0=sms` and start with the `prod` profile. Which list wins, and why?
- Add the metadata processor and find `learn.reminders.interval` in the generated JSON. What default does it show?

## References
- [Spring Boot: externalized configuration (property order, config data files, profiles in documents, imports, relaxed binding, conversion, validation, @Value comparison)](https://docs.spring.io/spring-boot/reference/features/external-config.html)
- [Spring Boot: generating configuration metadata with the annotation processor](https://docs.spring.io/spring-boot/specification/configuration-metadata/annotation-processor.html)
- [@DefaultValue Javadoc](https://docs.spring.io/spring-boot/api/java/org/springframework/boot/context/properties/bind/DefaultValue.html)
- [@ConfigurationPropertiesScan Javadoc](https://docs.spring.io/spring-boot/api/java/org/springframework/boot/context/properties/ConfigurationPropertiesScan.html)
- [ApplicationContextRunner Javadoc](https://docs.spring.io/spring-boot/api/java/org/springframework/boot/test/context/runner/ApplicationContextRunner.html)
- [Spring Boot: profiles](https://docs.spring.io/spring-boot/reference/features/profiles.html)
