**Baseline:** Spring Framework 7.1.0 on Java 25, without Spring Boot. The same `Environment` sits underneath Spring
Boot 4.2.0, which adds more property sources on top.
**Prerequisites:** "The IoC container and dependency injection" in this topic.

## What you will learn
- What the `Environment` is: profiles plus properties.
- Where property values come from, and which source wins when two define the same key.
- Read properties with `@Value` and with the `Environment` API, with defaults and required keys.
- Register beans only for some profiles with `@Profile`, and activate profiles.
- Why a missing placeholder can quietly become the literal text `${...}`, and how to make it fail instead.

## The Environment: profiles and properties
The Spring reference describes the `Environment` as modelling "two key aspects of the application environment:
profiles and properties". A **profile** is a named group of bean definitions that are registered only when that
profile is active, such as `prod` or `dev`. A **property** is a key and a value, such as `learn.reminder.hour=19`,
that can come from several places. Your code asks the `Environment` for `learn.reminder.hour`, and it searches its
property sources in order.

## Property sources and precedence
A plain Spring context uses a `StandardEnvironment`, which starts with two property sources: JVM system properties
(`-Dkey=value`) and then operating-system environment variables. Its Javadoc says system properties take precedence
over environment variables. `@PropertySource("classpath:learn.properties")` on a `@Configuration` class adds a
properties file, and you can put your own source in front of all of them with `addFirst`:

```mermaid
flowchart TD
  A["Sources added with addFirst"] --> B["JVM system properties: -Dlearn.reminder.hour=7"]
  B --> C["Environment variables: LEARN_REMINDER_HOUR=5"]
  C --> D["@PropertySource files: learn.properties"]
  D --> E["Not found: the default in ${key:default}, or a failure"]
```

The first source that has the key wins. In the worked example, `-Dlearn.reminder.hour=7` beat the environment
variable `LEARN_REMINDER_HOUR=5`, which beat the file's `19`.

Shells usually don't allow dots in environment variable names, so the environment-variable source also tries variants
of the name: for `learn.reminder.hour` it looks for `learn_reminder_hour`, `LEARN.REMINDER.HOUR` and
`LEARN_REMINDER_HOUR`. That's why `LEARN_REMINDER_HOUR` works.

When several `@PropertySource` files define the same key, the Javadoc says the last one processed wins, and that
the order depends on the order the configuration classes are registered. Don't build important overrides on that
order; use a higher source, such as a system property, instead.

Spring Boot adds more sources, such as `application.properties` and command-line arguments. Its documentation says
command-line properties take precedence over file-based ones. Binding to typed objects with
`@ConfigurationProperties` is also a Spring Boot feature, covered in the Spring Boot topic.

## Reading properties
**`@Value`** injects one value into a constructor parameter, field or `@Bean` method parameter:

- `@Value("${learn.reminder.hour}") int hour`: Spring converts the string to the parameter type.
- `@Value("${learn.reminder.tone:friendly}") String tone`: the text after the colon is the default.

**The `Environment` API** reads properties in code:

- `env.getProperty("learn.reminder.hour", Integer.class, 12)`: converted, with a default.
- `env.getRequiredProperty("learn.quiet.hours")`: throws `IllegalStateException` if the key can't be resolved.

**Lenient and strict placeholders.** The Spring reference says Spring provides a default lenient resolver for
`@Value`: a placeholder that can't be resolved is injected as its own name, so a missing `learn.banner` becomes
the string `${learn.banner}`. To fail at start-up instead, declare a `PropertySourcesPlaceholderConfigurer` bean.
The `@Bean` method must be `static`, so the configurer exists before the beans whose values it resolves.

## Profiles
`@Profile("prod")` on a `@Bean` method or a `@Configuration` class registers it only when `prod` is active.
Activate profiles with the `spring.profiles.active` property, for example `-Dspring.profiles.active=prod`, or in
code with `context.getEnvironment().setActiveProfiles("prod")` before the configuration is registered and the
context refreshed.

If no profile is active, the `default` profile is. A bean marked `@Profile("default")` is a fallback: as soon as
any other profile is active, it is not registered. `@Profile` also takes expressions: `!`, `&` and `|`, as in
`@Profile("prod & !eu")`. The reference notes that `&` and `|` can't be mixed without parentheses.

## Common mistakes
- **A missing property that isn't missing.** Without a `PropertySourcesPlaceholderConfigurer`, a typo in a key
  gives you the literal text `${...}`, which may only show up much later. Declare the configurer, or use defaults
  deliberately.
- **A non-static `PropertySourcesPlaceholderConfigurer` `@Bean` method.** The reference requires it to be
  `static`. Spring 7.1 logs that a non-static one stops annotations such as `@Autowired` from being processed in
  its configuration class.
- **Profile-specific beans everywhere.** Profiles are for wiring that really differs, such as an email sender in
  production and a log in development. For values that differ, use properties.
- **Relying on the order of `@PropertySource` files.** It depends on registration order. Use a higher-precedence
  source for overrides.
- **Secrets in properties files.** Files in the repository are read by everyone who can read the code. Supply
  secrets from the environment at run time.

## Worked example
Reminders for the learning app: the reminder hour and app name come from properties, and the notifier depends on
the profile. Use the `pom.xml` from "The IoC container and dependency injection", with `artifactId`
`learn-environment`. The properties files go in `src/main/resources`. `learn.properties`:

```properties
learn.app.name=Learn
learn.reminder.hour=19
```

`learn-prod.properties`:

```properties
learn.reminder.hour=8
learn.mail.from=reminders@example.com
```

`src/main/java/learn/LessonApp.java`:

```java
package learn;

import java.util.Arrays;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Profile;
import org.springframework.context.annotation.PropertySource;
import org.springframework.context.support.PropertySourcesPlaceholderConfigurer;
import org.springframework.core.env.Environment;
import org.springframework.core.env.MapPropertySource;

public class LessonApp {

    interface Notifier { String channel(); }

    record ReminderSettings(String appName, int hour, String tone) {}

    @Configuration
    @PropertySource("classpath:learn.properties")
    @Import(ProdConfig.class)
    static class AppConfig {
        @Bean
        @Profile("default")                    // only when no other profile is active
        Notifier logNotifier() { return () -> "log"; }

        @Bean
        ReminderSettings reminderSettings(@Value("${learn.app.name}") String appName,
                                          @Value("${learn.reminder.hour}") int hour,
                                          @Value("${learn.reminder.tone:friendly}") String tone) {
            return new ReminderSettings(appName, hour, tone);
        }
    }

    @Configuration
    @Profile("prod")
    @PropertySource("classpath:learn-prod.properties")
    static class ProdConfig {
        @Bean
        Notifier emailNotifier(@Value("${learn.mail.from}") String from) { return () -> "email from " + from; }
    }

    record Banner(String text) {}

    @Configuration
    static class BannerConfig {
        @Bean
        Banner banner(@Value("${learn.banner}") String text) { return new Banner(text); }   // no such property
    }

    @Configuration
    static class StrictPlaceholders {
        @Bean
        static PropertySourcesPlaceholderConfigurer placeholders() {   // static: it must run before other beans
            return new PropertySourcesPlaceholderConfigurer();
        }
    }

    static void show(String label, AnnotationConfigApplicationContext context) {
        Environment env = context.getEnvironment();
        System.out.println(label + ": profiles " + Arrays.toString(env.getActiveProfiles())
                + ", notifier " + context.getBean(Notifier.class).channel()
                + ", " + context.getBean(ReminderSettings.class));
    }

    static AnnotationConfigApplicationContext start(String... profiles) {
        var context = new AnnotationConfigApplicationContext();
        context.getEnvironment().setActiveProfiles(profiles);
        context.register(AppConfig.class);
        context.refresh();
        return context;
    }

    public static void main(String[] args) {
        try (var context = start()) {
            show("no profile", context);
        }
        try (var context = start("prod")) {
            show("prod", context);
        }
        try (var context = new AnnotationConfigApplicationContext()) {
            context.getEnvironment().getPropertySources()
                    .addFirst(new MapPropertySource("overrides", Map.of("learn.reminder.hour", "6")));
            context.register(AppConfig.class);
            context.refresh();
            show("override first", context);
        }
        try (var context = start()) {
            Environment env = context.getEnvironment();
            System.out.println("hour as int: " + env.getProperty("learn.reminder.hour", Integer.class, 12));
            System.out.println("missing with default: " + env.getProperty("learn.quiet.hours", "none"));
            try {
                env.getRequiredProperty("learn.quiet.hours");
            } catch (IllegalStateException e) {
                System.out.println("required but missing: " + e.getClass().getSimpleName());
            }
        }
        try (var context = new AnnotationConfigApplicationContext(BannerConfig.class)) {
            System.out.println("lenient placeholder: " + context.getBean(Banner.class).text());
        }
        try (var context = new AnnotationConfigApplicationContext(BannerConfig.class, StrictPlaceholders.class)) {
            System.out.println("strict placeholder started");
        } catch (RuntimeException e) {
            Throwable root = e;
            while (root.getCause() != null) root = root.getCause();
            System.out.println("strict placeholder: " + root.getMessage());
        }
    }
}
```

Run it:

```bash
mvn -q compile exec:java
```

Output (the same on JDK 25 and on JDK 21 with `-Dmaven.compiler.release=21`):

```text
no profile: profiles [], notifier log, ReminderSettings[appName=Learn, hour=19, tone=friendly]
prod: profiles [prod], notifier email from reminders@example.com, ReminderSettings[appName=Learn, hour=8, tone=friendly]
override first: profiles [], notifier log, ReminderSettings[appName=Learn, hour=6, tone=friendly]
hour as int: 19
missing with default: none
required but missing: IllegalStateException
lenient placeholder: ${learn.banner}
strict placeholder: Could not resolve placeholder 'learn.banner' in value "${learn.banner}"
```

What happened:
- With no profile active, the `default` profile applied, so `logNotifier` was registered, and the hour came from
  `learn.properties`. `tone` was missing everywhere, so `@Value` used its default, `friendly`.
- With `prod`, `ProdConfig` and its `learn-prod.properties` joined in. Its `learn.reminder.hour=8` won over the
  first file here, and the `default` profile stopped applying.
- A source added with `addFirst` beat both files.
- The `Environment` API converted the hour to an `Integer`, used a default for a missing key, and threw for a
  required one.
- `learn.banner` doesn't exist. Without a placeholder configurer it came through as its own text; with a static
  `PropertySourcesPlaceholderConfigurer`, the context failed to start.

`exec:java` runs the program inside Maven's JVM, so `-D` options reach it as system properties. With an
environment variable and a system property set, the first line changes as the precedence diagram says:

```bash
LEARN_REMINDER_HOUR=5 mvn -q exec:java
LEARN_REMINDER_HOUR=5 mvn -q exec:java -Dlearn.reminder.hour=7
```

```text
no profile: profiles [], notifier log, ReminderSettings[appName=Learn, hour=5, tone=friendly]
no profile: profiles [], notifier log, ReminderSettings[appName=Learn, hour=7, tone=friendly]
```

(Only the first line of each run is shown.)

## Practice and self-review
- Add a `dev` profile with a `consoleNotifier` bean. Start the context with `dev` and then with `dev` and `prod`
  together. What does `getBean(Notifier.class)` do in the second case, and how would you fix it?
- Replace `@Profile("prod")` on `ProdConfig` with `@Profile("prod & !eu")`, add an `eu` profile, and check which
  combinations still get the email notifier.
- Move `StrictPlaceholders` into `AppConfig` and make its `@Bean` method non-static. Spring logs an INFO message
  about it: read it and explain what it warns about.
- List every property the example reads, and for each one say which source a production deployment should set it
  from.

## References
- [Spring Framework reference: Environment abstraction, profiles and @PropertySource](https://docs.spring.io/spring-framework/reference/core/beans/environment.html)
- [Using @Value: lenient resolution and PropertySourcesPlaceholderConfigurer](https://docs.spring.io/spring-framework/reference/core/beans/annotation-config/value-annotations.html)
- [StandardEnvironment: default property sources and their order](https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/core/env/StandardEnvironment.html)
- [SystemEnvironmentPropertySource: name variants for environment variables](https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/core/env/SystemEnvironmentPropertySource.html)
- [PropertyResolver: getProperty and getRequiredProperty](https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/core/env/PropertyResolver.html)
- [@PropertySource: placeholders, repeatable use and override order](https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/context/annotation/PropertySource.html)
- [@Profile: activation and the default profile](https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/context/annotation/Profile.html)
- [Profiles: expression syntax](https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/core/env/Profiles.html)
- [Spring Boot: externalized configuration and its source order](https://docs.spring.io/spring-boot/reference/features/external-config.html)
