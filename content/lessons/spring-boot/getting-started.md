**Baseline:** Spring Boot 4.2.0 (Spring Framework 7.1.0) on Java 25. Spring Boot 4.2 needs at least Java 17 and
supports up to Java 27, so the example also runs on Java 21.
**Prerequisites:** Java basics (classes, records, annotations). "The IoC container and dependency injection" and
"Configuration, profiles, properties and the Environment" in the Spring Core topic explain the container that
Spring Boot sets up for you.

## What you will learn
- Generate a Spring Boot project, and what the `pom.xml`, the starters and the main class do.
- What happens between `main` and "Started", including auto-configuration.
- Read the conditions report to see why a feature was or wasn't configured.
- Change behaviour with `application.yml`, profiles, environment variables and command-line arguments, and know
  which one wins.

## Generate the project
Spring Initializr at [start.spring.io](https://start.spring.io) generates a project. Choose Maven, Java, Spring Boot
4.2.0 and Java 25, and add the **Spring Web** dependency. You get:
- A `pom.xml` whose parent is `spring-boot-starter-parent`. Spring Boot manages the versions of the libraries it
  supports, so your dependencies don't need versions.
- **Starters**, which the Spring Boot docs call "a set of convenient dependency descriptors". In Spring Boot 4 the
  starter for Spring MVC and Tomcat is `spring-boot-starter-webmvc`; the older `spring-boot-starter-web` is
  deprecated in its favour.
- A main class annotated with `@SpringBootApplication`, in the root package of your code.

`@SpringBootApplication` is shorthand for three annotations: `@SpringBootConfiguration` (a configuration class),
`@EnableAutoConfiguration` and `@ComponentScan`. Component scanning starts in the main class's package, which is
why the docs recommend putting the main class "in a root package above other classes": a controller in a sibling
package is never found.

## From main to Started
```mermaid
flowchart TD
  A["main calls SpringApplication.run"] --> B["Prepare the Environment: application.yml, profiles,<br/>environment variables, command-line arguments"]
  B --> C["Create the ApplicationContext"]
  C --> D["Component scan from the main class's package"]
  D --> E["Auto-configuration: conditional beans for what is on the class path"]
  E --> F["Create the beans, start embedded Tomcat on port 8080"]
  F --> G["Started DemoApplication"]
```

**Auto-configuration** creates the beans you would otherwise write yourself. Each auto-configuration class is
conditional: it applies only if, for example, a class is on the class path and you haven't defined a bean of that
type. The docs call this non-invasive: "if you add your own `DataSource` bean, the default embedded database support
backs away." A later lesson in this topic covers conditions and writing your own.

Start the application with `--debug` to log a **conditions report** listing which auto-configurations matched and
why. In the worked example it includes:

```text
   DispatcherServletAutoConfiguration matched:
      - @ConditionalOnClass found required class 'org.springframework.web.servlet.DispatcherServlet' (OnClassCondition)
```

The report also explains a common first failure. Add **Spring Data JPA** with no database settings and no embedded
database, and the report shows `DataSourceAutoConfiguration matched` because `javax.sql.DataSource` is on the class
path. Start-up then stops with:

```text
Failed to configure a DataSource: 'url' attribute is not specified and no embedded datasource could be configured.
```

## Configuration and profiles
Spring Boot reads properties from many sources. The docs list them in order, and "later property sources can
override the values defined in earlier ones". The ones you meet first, from weakest to strongest:
1. Config data: `application.properties` or `application.yml` in `src/main/resources`, then profile-specific files
   such as `application-dev.yml`, which "always" override the non-specific ones.
2. OS environment variables. `app.greeting` can be set as `APP_GREETING`: replace dots with underscores, remove
   dashes and use upper case.
3. Command-line arguments, such as `--app.greeting=Hey`.

A **profile** is activated with `spring.profiles.active`, for example `--spring.profiles.active=dev` on the command
line, or `-Dspring-boot.run.profiles=dev` with the Maven plugin's `spring-boot:run` goal. Keep secrets out of
these files and pass them in as environment variables.

## Common mistakes
- **Main class in the default package, or below the code it should find.** Component scanning misses classes outside
  the main class's package. The docs say the default package "is generally discouraged and should be avoided".
- **Adding starters you don't use.** Each one can switch on auto-configuration, such as the JPA starter demanding a
  database.
- **Using the deprecated `spring-boot-starter-web`.** Use `spring-boot-starter-webmvc` in Spring Boot 4.
- **Expecting a profile file to beat an environment variable.** Profile-specific files override the base files, but
  environment variables and command-line arguments override both.
- **Secrets in `application.yml`.** Everyone with the repository can read them.

## Worked example
Replace `DemoApplication.java` with:

```java
package com.example.demo;

import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@SpringBootApplication
public class DemoApplication {
    public static void main(String[] args) {
        SpringApplication.run(DemoApplication.class, args);
    }
}

@RestController
class GreetingController {
    private final String greeting;

    GreetingController(@Value("${app.greeting}") String greeting) {
        this.greeting = greeting;
    }

    @GetMapping("/hello")
    Map<String, String> hello() {
        return Map.of("message", greeting);
    }
}
```

`src/main/resources/application.yml`:

```yaml
app:
  greeting: Hello from Spring Boot
```

`src/main/resources/application-dev.yml`:

```yaml
app:
  greeting: Hello from the dev profile
```

Build the executable jar, start it, and call it from a second terminal:

```bash
./mvnw package
java -jar target/demo-0.0.1-SNAPSHOT.jar
curl localhost:8080/hello
```

Output:

```text
{"message":"Hello from Spring Boot"}
```

The start-up log includes `No active profile set, falling back to 1 default profile: "default"` and
`Tomcat started on port 8080 (http) with context path '/'`. Each of these starts gives the response next to it (run on
JDK 25.0.5.1, and the same on JDK 21.0.13):

| Start with | `/hello` returns |
|---|---|
| `java -jar target/demo-0.0.1-SNAPSHOT.jar --spring.profiles.active=dev` | `{"message":"Hello from the dev profile"}` |
| `APP_GREETING=Hi java -jar target/demo-0.0.1-SNAPSHOT.jar` | `{"message":"Hi"}` |
| `APP_GREETING=Hi java -jar target/demo-0.0.1-SNAPSHOT.jar --spring.profiles.active=dev` | `{"message":"Hi"}` |
| `APP_GREETING=Hi java -jar target/demo-0.0.1-SNAPSHOT.jar --app.greeting=Hey` | `{"message":"Hey"}` |

The profile file beat `application.yml`, the environment variable beat both files, and the command-line argument
beat the environment variable, as the order above says. During development, `./mvnw spring-boot:run` builds and
starts the application in one step.

## Practice and self-review
- Set `server.port: 9090` in `application.yml` and find the port in the start-up log.
- Move `GreetingController` to a package `com.other` and restart. What happens to `/hello`, and why?
- Add the Spring Data JPA starter and start the application. Read the failure, then add the H2 database dependency
  and start it again. Which line in the `--debug` report changed?
- Start with `--debug` and find one auto-configuration in "Negative matches". Explain in one sentence why it didn't
  apply.

## References
- [Spring Boot system requirements](https://docs.spring.io/spring-boot/system-requirements.html)
- [Build systems: dependency management and starters](https://docs.spring.io/spring-boot/reference/using/build-systems.html)
- [Using the @SpringBootApplication annotation](https://docs.spring.io/spring-boot/reference/using/using-the-springbootapplication-annotation.html)
- [Structuring your code: the main class and the default package](https://docs.spring.io/spring-boot/reference/using/structuring-your-code.html)
- [Auto-configuration and the --debug conditions report](https://docs.spring.io/spring-boot/reference/using/auto-configuration.html)
- [Externalized configuration: property source order and environment variables](https://docs.spring.io/spring-boot/reference/features/external-config.html)
- [Profiles](https://docs.spring.io/spring-boot/reference/features/profiles.html)
- [Maven plugin: running your application with spring-boot:run](https://docs.spring.io/spring-boot/maven-plugin/run.html)
- [Spring quickstart](https://spring.io/quickstart)
