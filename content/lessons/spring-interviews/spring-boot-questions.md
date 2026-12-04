**Baseline:** Spring Boot 4.2.0 (Spring Framework 7.1), Java 21. **Who this is for:** developers who have built a Boot service and now have to explain what Boot does for them. Step 11 of the Java Interviews track covers `@SpringBootApplication` and conditions at a first level; this lesson goes deeper and adds what changed in Boot 4.

## What changed in Spring Boot 4

Interviewers in late 2026 will ask what you know about the 4.x line. These facts come from the official release
notes and migration guide:

| Area | Spring Boot 4 |
|---|---|
| Platform | Spring Framework 7, Jakarta EE 11 (Servlet 6.1), Java 17 or later; Boot 4.2 uses Framework 7.1 |
| Modules | The auto-configure jar is split into focused modules, and starters match them: `spring-boot-starter-webmvc` replaces `spring-boot-starter-web` (still published in 4.2, but deprecated), and `spring-boot-starter-aop` became `spring-boot-starter-aspectj` |
| Tests | Each starter has a `-test` companion, such as `spring-boot-starter-webmvc-test`; `@MockBean` and `@SpyBean` are removed in favour of `@MockitoBean` and `@MockitoSpyBean` |
| JSON | Jackson 3 (packages under `tools.jackson`) is preferred; Jackson 2 support is deprecated |
| Null safety | JSpecify nullability annotations across the Boot and Framework APIs |
| Web | First-class API versioning (`spring.mvc.apiversion.*`) and auto-configured HTTP service clients |
| Removed | Undertow, which doesn't yet support Servlet 6.1, and everything deprecated in 3.x |
| Boot 4.2 | `RestTemplate` and `TestRestTemplate` support deprecated: use `RestClient` and `RestTestClient` |

For an upgrade, the guide's advice is to move to the latest 3.5 first, then to 4.0.
`spring-boot-starter-classic` and `spring-boot-starter-test-classic` bring back every module at once as a
temporary bridge.

## Starter questions

**Q: What is a starter?**
A dependency with no code of its own that pulls in a tested set of libraries for one job, plus the
auto-configuration module for it. Versions come from `spring-boot-dependencies`, which `spring-boot-starter-parent`
imports, so you don't write version numbers for managed libraries.

**Q: What does `@SpringBootApplication` combine?**
`@SpringBootConfiguration` (a `@Configuration`), `@EnableAutoConfiguration` and `@ComponentScan` from the class's
own package downward. That last part is why the main class belongs in the root package: beans in sibling packages
aren't found.

**Q: What is a profile?**
A named set of configuration and beans, switched on with `spring.profiles.active=prod`. Boot loads
`application-prod.properties` on top of `application.properties`, and `@Profile("prod")` beans are created only
then. Profile groups (`spring.profiles.group.prod=proddb,prodmq`) activate several at once.

**Q: What does Actuator give you?**
Production endpoints: `health` (with liveness and readiness groups), `metrics`, `info`, `env`, `loggers`,
`threaddump` and more. Over HTTP only `health` is exposed by default
(`management.endpoints.web.exposure.include=health`). Expose others deliberately, and protect them: `env` and
`configprops` reveal configuration.

## Beginner questions

**Q: In what order do property sources override each other?**
Later wins. The main ones, from lowest to highest: default properties, `@PropertySource`, config data files, OS
environment variables, Java system properties, `SPRING_APPLICATION_JSON`, command-line arguments, then test
properties. Within config data, a profile-specific file beats the plain one, and a file outside the jar beats the
one inside it. The worked example proves three of these.

**Q: `@Value` or `@ConfigurationProperties`?**
`@ConfigurationProperties` binds a whole prefix to a typed object, ideally a record, with relaxed binding
(`SHOP_TIMEOUT` and `shop.timeout` are the same key), conversions such as `2s` to a `Duration`, defaults with
`@DefaultValue`, and validation with `@Validated`. It is one place to see every setting. `@Value("${...}")` suits a
single value, and its SpEL support is rarely worth the scattered keys.

**Q: Which environment variable sets `shop.max-items`, and which sets the first entry of a `shop.hosts` list?**
`SHOP_MAXITEMS` and `SHOP_HOSTS_0`. The documented rule replaces dots with underscores, removes dashes, upper-cases
the name, and writes a list index as its own segment, `_0_` or a trailing `_0`. `SHOP_MAX_ITEMS` also binds on Spring
Boot 4.2, through a legacy mapping, but it reads like `shop.max.items`, so use the documented form. When in doubt,
the Actuator `configprops` endpoint shows the value each property was bound to.

**Q: How do you see why an auto-configuration did or didn't apply?**
Start with `--debug`, which prints the condition evaluation report: positive matches, negative matches and the
reason for each. With Actuator, the `conditions` endpoint gives the same report from a running application.

**Q: How do you switch off one auto-configuration?**
Usually by defining your own bean, because most auto-configured beans are `@ConditionalOnMissingBean`. To remove
one completely, use `@SpringBootApplication(exclude = ...)` or `spring.autoconfigure.exclude`.

## Intermediate questions

**Q: How does Boot find auto-configurations, and how do you write your own?**
At start-up it reads every `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports` file
on the class path; `spring.factories` stopped working for this in Boot 3.0. Each listed class carries
`@AutoConfiguration`, which implies `proxyBeanMethods = false`, and conditions. Auto-configurations are processed
after your own configuration, so `@ConditionalOnMissingBean` sees your beans. Keep the class out of any
component-scanned package, or it is loaded as ordinary configuration and the ordering breaks. Order between
auto-configurations with `@AutoConfiguration(after = ...)`.

**Q: How did Boot 4's modularisation change auto-configuration?**
In Boot 3, one large `spring-boot-autoconfigure` jar held the auto-configuration for every technology, and
`@ConditionalOnClass` switched most of it off. In Boot 4 each technology has its own module, with its own
auto-configuration, properties and test support, brought in by its starter. The class path is smaller, start-up
evaluates fewer conditions, and the dependency list says exactly what the application uses. The cost is
migration: starter names and some packages changed.

**Q: Why use a record for `@ConfigurationProperties`?**
Constructor binding makes it immutable: no setter can change a setting at run time, and every field is set once.
Combine it with `@Validated` and constraints such as `@NotNull`, and a missing setting fails start-up with a clear
message instead of a `NullPointerException` at the first request.

## Final-round questions

**Q: The same jar must run in five environments. How do you manage configuration and secrets?**
Keep defaults in `application.properties`, environment differences in environment variables or mounted files,
and secrets in a secret manager (Vault, a cloud secret store or Kubernetes Secrets), never in Git.
`spring.config.import` loads extra sources, such as `configtree:` for mounted secret files. Use profiles for real
behaviour differences, not one per environment. Validate the properties record so a bad deployment fails fast.

**Q: Start-up fails with "Failed to configure a DataSource" after someone added a dependency. Explain and fix.**
A starter brought the JDBC module, and its auto-configuration requires a URL that nobody set. Decide whether the
service needs a database. If yes, set `spring.datasource.url`. If it came in transitively, exclude the dependency
rather than the auto-configuration. The interviewer wants to hear the conditional mechanism, not a guess.

**Q: How would you ship an internal starter for your company's audit logging?**
Two parts. An auto-configure module with `@AutoConfiguration`, `@ConditionalOnClass` on the library,
`@ConditionalOnMissingBean` on every bean so teams can override it, a `@ConfigurationProperties` class for the
settings, and an `.imports` file. Then a starter that depends on it and the library. Test it with
`ApplicationContextRunner`, which runs the configuration under different properties and class paths in
milliseconds.

## Worked example

A tiny auto-configuration that backs off, and a properties record whose values come from three different
sources. Generate a Spring Boot 4.2 project named `shop` with no extra dependencies, and replace the generated
application class.

Save as `src/main/java/com/example/shop/ShopApplication.java`:

```java
package com.example.shop;

import com.example.autoconfig.GreetingAutoConfiguration.Greeter;
import java.time.Duration;
import java.util.List;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;
import org.springframework.boot.context.properties.bind.DefaultValue;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.core.env.PropertySource;

@SpringBootApplication
@ConfigurationPropertiesScan
public class ShopApplication {
    public static void main(String[] args) {
        SpringApplication.run(ShopApplication.class, args).close();
    }

    @Bean
    @Profile("prod")
    Greeter customGreeter() {               // the auto-configured Greeter backs off
        return name -> "Welcome back, " + name;
    }

    @Bean
    ApplicationRunner report(ShopProperties shop, Greeter greeter, ConfigurableEnvironment env) {
        return args -> {
            System.out.println(shop);
            for (String key : List.of("shop.region", "shop.timeout", "shop.retries")) {
                System.out.println(key + " <- " + winner(env, key));
            }
            System.out.println(greeter.greet("Asha"));
        };
    }

    // The first property source that has the key wins; skip Boot's view over all of them.
    static String winner(ConfigurableEnvironment env, String key) {
        for (PropertySource<?> source : env.getPropertySources()) {
            if (!source.getName().equals("configurationProperties") && source.containsProperty(key)) {
                return source.getName();
            }
        }
        return "no source (@DefaultValue)";
    }
}

@ConfigurationProperties("shop")
record ShopProperties(String region, Duration timeout, @DefaultValue("3") int retries, List<String> currencies) {}
```

Save as `src/main/java/com/example/autoconfig/GreetingAutoConfiguration.java`, outside the scanned package:

```java
package com.example.autoconfig;

import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;

@AutoConfiguration
@ConditionalOnProperty(name = "greeter.enabled", havingValue = "true", matchIfMissing = true)
public class GreetingAutoConfiguration {
    public interface Greeter {
        String greet(String name);
    }

    @Bean
    @ConditionalOnMissingBean
    Greeter defaultGreeter() {
        return name -> "Hello, " + name;
    }
}
```

Register it in `src/main/resources/META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`:

```
com.example.autoconfig.GreetingAutoConfiguration
```

Save as `src/main/resources/application.properties`:

```properties
shop.region=us
shop.timeout=2s
shop.currencies=USD,EUR
```

Save as `src/main/resources/application-prod.properties`:

```properties
shop.region=eu
```

Build with `./mvnw -q package -DskipTests`, then run it twice:

```bash
OPTS="--spring.main.banner-mode=off --logging.level.root=off"
java -jar target/shop-0.0.1-SNAPSHOT.jar $OPTS
echo ---
SHOP_TIMEOUT=5s java -jar target/shop-0.0.1-SNAPSHOT.jar $OPTS --spring.profiles.active=prod --shop.retries=7
```

Expected output:

```text
ShopProperties[region=us, timeout=PT2S, retries=3, currencies=[USD, EUR]]
shop.region <- Config resource 'class path resource [application.properties]' via location 'optional:classpath:/'
shop.timeout <- Config resource 'class path resource [application.properties]' via location 'optional:classpath:/'
shop.retries <- no source (@DefaultValue)
Hello, Asha
---
ShopProperties[region=eu, timeout=PT5S, retries=7, currencies=[USD, EUR]]
shop.region <- Config resource 'class path resource [application-prod.properties]' via location 'optional:classpath:/'
shop.timeout <- systemEnvironment
shop.retries <- commandLineArgs
Welcome back, Asha
```

In the second run the profile file beat `application.properties`, the environment variable `SHOP_TIMEOUT` beat
both files through relaxed binding, and the command-line argument beat everything. The `prod` profile also
defined its own `Greeter`, so the auto-configured one backed off.

## Practise it

**Practice:** Add `@Validated` to `ShopProperties` and `@NotBlank` to `region` (add `spring-boot-starter-validation`),
then start with `--shop.region=`. Read the failure message. Next, run with `--greeter.enabled=false` and no
profile, and explain the start-up error in terms of conditions. Finally, write an `ApplicationContextRunner` test
for `GreetingAutoConfiguration` that covers both cases.

## References
- [Spring Boot 4.0 migration guide](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.0-Migration-Guide)
- [Spring Boot: externalised configuration](https://docs.spring.io/spring-boot/reference/features/external-config.html)
- [Spring Boot: creating your own auto-configuration](https://docs.spring.io/spring-boot/reference/features/developing-auto-configuration.html)
- [Spring Boot: Actuator endpoints](https://docs.spring.io/spring-boot/reference/actuator/endpoints.html)
