**Baseline:** Spring Boot 4.2.0 (Spring Framework 7.1.0) on Java 25; the example also runs on Java 21.
**Prerequisites:** "Bootstrap a project" in this topic, and "The IoC container and dependency injection" in the
Spring Core topic.

## What you will learn
- How Spring Boot finds auto-configuration classes and decides which of them apply.
- The main conditions: class, bean, property, resource and web application.
- Why your own bean makes an auto-configured one back off, and how to see that in the conditions report.
- Exclude an auto-configuration, write your own, and test it with `ApplicationContextRunner`.

## Where auto-configuration comes from
`@SpringBootApplication` includes `@EnableAutoConfiguration`. At start-up, Spring Boot reads every
`META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports` file on the class path. Each
lists auto-configuration classes, one per line, and each class is annotated with `@AutoConfiguration` (available
since Spring Boot 2.7). Spring Boot's own modules ship such files, and a library you add can ship its own.

The docs are firm that auto-configurations "must be loaded *only* by being named in the imports file", and never
found by component scanning. Keep them in a package your application doesn't scan.

```mermaid
flowchart TD
  A["@SpringBootApplication"] --> B["Your beans: component scan and @Bean methods"]
  A --> C["@EnableAutoConfiguration reads every AutoConfiguration.imports file"]
  B --> D{"For each auto-configuration class: do its conditions match?"}
  C --> D
  D -->|"no"| E["Skipped, and listed under Negative matches"]
  D -->|"yes"| F{"For each @Bean method: do its conditions match?"}
  F -->|"no, e.g. you defined that bean"| G["Backs off"]
  F -->|"yes"| H["Bean created"]
```

Your own bean definitions are registered first. That is why a bean condition in an auto-configuration can see
them, and why the docs recommend using `@ConditionalOnBean` and `@ConditionalOnMissingBean` only on
auto-configuration classes.

## Conditions
| Condition | Applies when |
|---|---|
| `@ConditionalOnClass`, `@ConditionalOnMissingClass` | A class is, or isn't, on the class path |
| `@ConditionalOnBean`, `@ConditionalOnMissingBean` | A bean of a type or name does, or doesn't, exist |
| `@ConditionalOnProperty` | A property has a value; by default, it exists and isn't `false` |
| `@ConditionalOnResource` | A resource, such as a file on the class path, exists |
| `@ConditionalOnWebApplication`, `@ConditionalOnNotWebApplication` | The application is, or isn't, a web application |

Two details matter in practice:
- On a `@Bean` method, `@ConditionalOnMissingBean` with no attributes matches on the method's return type. That is
  the usual back-off pattern: define your own bean of that type and the default disappears.
- `@ConditionalOnProperty` has `havingValue` and `matchIfMissing`. `matchIfMissing` defaults to `false`, so a feature
  that should be on unless switched off needs `matchIfMissing = true`.

Order between auto-configurations is set with the `before` and `after` attributes of `@AutoConfiguration`, or with
`@AutoConfigureBefore` and `@AutoConfigureAfter`.

## Seeing and changing what applied
- `--debug` logs the conditions report, with "Positive matches" and "Negative matches" and the reason for each.
  With Actuator, the `conditions` endpoint (`/actuator/conditions`) gives the same information from a running
  application.
- To turn an auto-configuration off, use `@SpringBootApplication(exclude = DataSourceAutoConfiguration.class)`,
  `excludeName` with the fully qualified name when the class isn't on the class path, or the
  `spring.autoconfigure.exclude` property.

## Writing your own
A library that wants to configure itself ships an auto-configuration class, registers it in its own imports file,
and guards every bean with conditions, so the application can override any of them. Test it with
`ApplicationContextRunner`: each test builds a small context from the auto-configuration, optional user
configuration and properties, and checks the result with AssertJ.

If you publish it as a starter, the docs say: "Do not start your module names with `spring-boot`, even if you use a
different Maven `groupId`." Their example is `acme-spring-boot` for the auto-configuration module and
`acme-spring-boot-starter` for the starter.

## Common mistakes
- **Auto-configuration in a scanned package.** It is then picked up as ordinary configuration, too early for its
  bean conditions to see the application's beans. Keep it outside the main class's package.
- **`@ConditionalOnMissingBean` on a regular `@Configuration` class.** Its result depends on the order beans happen
  to be registered. Use it in auto-configuration.
- **Forgetting `matchIfMissing = true`.** A feature you meant to be on by default stays off until someone sets the
  property.
- **Guessing why something wasn't configured.** Read the conditions report; it names the condition that failed.
- **Excluding by class when the class isn't on the class path.** Use `excludeName` or the property instead.

## Worked example
A small library provides a default `Greeter` that an application can replace or switch off. The application starts
three times: with the defaults, with its own `Greeter`, and with the property turned off. After each start it
prints the `Greeter` it got and the conditions report entries for the library's auto-configuration.

Generate a project with no dependencies besides `spring-boot-starter` (the core starter), and add
`spring-boot-starter-test` for the test. The library's auto-configuration,
`src/main/java/com/example/autoconfig/GreetingAutoConfiguration.java`:

```java
package com.example.autoconfig;

import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;

/** What a library would ship: a default Greeter, unless the application says otherwise. */
@AutoConfiguration
@ConditionalOnProperty(prefix = "learn.greeting", name = "enabled", havingValue = "true", matchIfMissing = true)
public class GreetingAutoConfiguration {

    public interface Greeter { String greet(String learner); }

    @Bean
    @ConditionalOnMissingBean          // backs off if the application defines its own Greeter
    Greeter defaultGreeter() {
        return learner -> "Welcome back, " + learner;
    }
}
```

Register it in `src/main/resources/META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`:

```
com.example.autoconfig.GreetingAutoConfiguration
```

The application's own `Greeter`, in a package outside the scan so that only the second start includes it,
`src/main/java/com/example/custom/CustomGreeter.java`:

```java
package com.example.custom;

import com.example.autoconfig.GreetingAutoConfiguration.Greeter;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** The application's own Greeter: outside the scanned package, so only the second run adds it. */
@Configuration
public class CustomGreeter {
    @Bean
    Greeter friendlyGreeter() { return learner -> "Hi " + learner + ", ready for lesson 3?"; }
}
```

The application, `src/main/java/com/example/learn/LearnApplication.java`:

```java
package com.example.learn;

import com.example.autoconfig.GreetingAutoConfiguration;
import com.example.autoconfig.GreetingAutoConfiguration.Greeter;
import com.example.custom.CustomGreeter;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.autoconfigure.condition.ConditionEvaluationReport;
import org.springframework.context.ConfigurableApplicationContext;

@SpringBootApplication
public class LearnApplication {

    public static void main(String[] args) {
        report("defaults", run(new Class<?>[] {LearnApplication.class}, args));
        report("own Greeter", run(new Class<?>[] {LearnApplication.class, CustomGreeter.class}, args));
        String[] disabled = append(args, "--learn.greeting.enabled=false");
        report("enabled=false", run(new Class<?>[] {LearnApplication.class}, disabled));
    }

    static ConfigurableApplicationContext run(Class<?>[] sources, String[] args) {
        SpringApplication app = new SpringApplication(sources);
        return app.run(args);
    }

    static void report(String label, ConfigurableApplicationContext context) {
        try (context) {
            var greeters = context.getBeansOfType(Greeter.class);
            System.out.println(label + ": " + (greeters.isEmpty() ? "no Greeter bean"
                    : greeters.keySet() + " says \"" + greeters.values().iterator().next().greet("asha") + "\""));
            ConditionEvaluationReport.get(context.getBeanFactory()).getConditionAndOutcomesBySource()
                    .forEach((source, outcomes) -> {
                        if (source.startsWith(GreetingAutoConfiguration.class.getName())) {
                            outcomes.forEach(o -> System.out.println("  " + source.substring(source.lastIndexOf('.') + 1)
                                    + ": " + (o.getOutcome().isMatch() ? "matched" : "did not match")
                                    + ", " + o.getOutcome().getMessage()));
                        }
                    });
        }
    }

    static String[] append(String[] args, String extra) {
        String[] all = java.util.Arrays.copyOf(args, args.length + 1);
        all[args.length] = extra;
        return all;
    }
}
```

Build and run it:

```bash
./mvnw package
java -jar target/learn-0.0.1-SNAPSHOT.jar --spring.main.banner-mode=off --logging.level.root=off
```

Output (the same on JDK 25 and 21):

```text
defaults: [defaultGreeter] says "Welcome back, asha"
  GreetingAutoConfiguration: matched, @ConditionalOnProperty (learn.greeting.enabled=true) matched
  GreetingAutoConfiguration#defaultGreeter: matched, @ConditionalOnMissingBean (types: com.example.autoconfig.GreetingAutoConfiguration$Greeter; SearchStrategy: all) did not find any beans
own Greeter: [friendlyGreeter] says "Hi asha, ready for lesson 3?"
  GreetingAutoConfiguration: matched, @ConditionalOnProperty (learn.greeting.enabled=true) matched
  GreetingAutoConfiguration#defaultGreeter: did not match, @ConditionalOnMissingBean (types: com.example.autoconfig.GreetingAutoConfiguration$Greeter; SearchStrategy: all) found beans of type 'com.example.autoconfig.GreetingAutoConfiguration$Greeter' friendlyGreeter
enabled=false: no Greeter bean
  GreetingAutoConfiguration: did not match, @ConditionalOnProperty (learn.greeting.enabled=true) found different value in property 'enabled'
```

What happened:
- **Defaults.** The property condition matched because the property is missing and `matchIfMissing = true`, and
  `@ConditionalOnMissingBean` found no `Greeter`, so `defaultGreeter` was created.
- **Own Greeter.** The auto-configuration class still matched, but its `@Bean` method backed off: the report names
  `friendlyGreeter` as the bean it found.
- **`enabled=false`.** The whole auto-configuration was skipped, so there is no `Greeter` at all.

The same three cases as a test, `src/test/java/com/example/autoconfig/GreetingAutoConfigurationTest.java`, which
`./mvnw package` runs before building the jar (`Tests run: 3, Failures: 0, Errors: 0, Skipped: 0`):

```java
package com.example.autoconfig;

import static org.assertj.core.api.Assertions.assertThat;

import com.example.autoconfig.GreetingAutoConfiguration.Greeter;
import org.junit.jupiter.api.Test;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

class GreetingAutoConfigurationTest {

    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withConfiguration(AutoConfigurations.of(GreetingAutoConfiguration.class));

    @Test
    void providesADefaultGreeter() {
        runner.run(context -> assertThat(context.getBean(Greeter.class).greet("asha")).isEqualTo("Welcome back, asha"));
    }

    @Test
    void backsOffWhenTheApplicationHasAGreeter() {
        runner.withUserConfiguration(OwnGreeter.class)
                .run(context -> assertThat(context).hasSingleBean(Greeter.class).hasBean("ownGreeter"));
    }

    @Test
    void canBeSwitchedOff() {
        runner.withPropertyValues("learn.greeting.enabled=false")
                .run(context -> assertThat(context).doesNotHaveBean(Greeter.class));
    }

    @Configuration
    static class OwnGreeter {
        @Bean
        Greeter ownGreeter() { return learner -> "Hello " + learner; }
    }
}
```

## Practice and self-review
- Add `@ConditionalOnClass(name = "com.example.missing.Thing")` to `GreetingAutoConfiguration` and run again. What
  does the report say, and what happens to all three starts?
- Exclude `GreetingAutoConfiguration` with `spring.autoconfigure.exclude` instead of the property. How does the
  report entry change?
- Add a fourth test: with `learn.greeting.enabled=false` *and* a user `Greeter`, which beans exist?
- Start any web application from earlier lessons with `--debug`, and find one auto-configuration in "Negative
  matches" that you didn't expect. Which condition stopped it?

## References
- [Spring Boot: creating your own auto-configuration (imports file, conditions, testing, naming)](https://docs.spring.io/spring-boot/reference/features/developing-auto-configuration.html)
- [Spring Boot: auto-configuration, the --debug report and excluding](https://docs.spring.io/spring-boot/reference/using/auto-configuration.html)
- [@AutoConfiguration Javadoc](https://docs.spring.io/spring-boot/api/java/org/springframework/boot/autoconfigure/AutoConfiguration.html)
- [@ConditionalOnMissingBean Javadoc](https://docs.spring.io/spring-boot/api/java/org/springframework/boot/autoconfigure/condition/ConditionalOnMissingBean.html)
- [@ConditionalOnProperty Javadoc](https://docs.spring.io/spring-boot/api/java/org/springframework/boot/autoconfigure/condition/ConditionalOnProperty.html)
- [Actuator conditions endpoint](https://docs.spring.io/spring-boot/api/rest/actuator/conditions.html)
