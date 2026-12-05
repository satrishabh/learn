**Baseline:** Spring Boot 4.2.0 (Spring Framework 7.1), Java 21. **Prerequisites:** Java basics (classes, records, annotations) and JDK 17 or later.

## What you will learn
How to generate a Spring Boot project, what auto-configuration does with your dependencies, and how `application.yml` and profiles change behaviour without code changes.

## Generate the project
At start.spring.io, choose Maven, Java and the current Spring Boot version, and add only **Spring Web**. You get a `pom.xml` that inherits managed library versions from `spring-boot-starter-parent`, the `mvnw` Maven wrapper so every machine builds the same way, and a `DemoApplication` class with a `main` method.

## Auto-configuration
A **starter** is one dependency that pulls in a tested set of libraries; the web starter (`spring-boot-starter-webmvc` in Spring Boot 4) brings Spring MVC, Jackson and embedded Tomcat. `@SpringBootApplication` turns on auto-configuration: at startup Spring Boot inspects the classpath and your properties and creates the beans you would otherwise write, here a server on port 8080 with JSON support.

Each auto-configuration is conditional and backs off when you define your own bean. This also explains a common first failure: add **Spring Data JPA** with no `spring.datasource.url` and no embedded database, and startup fails because there is nothing to connect to: "Failed to configure a DataSource: 'url' attribute is not specified and no embedded datasource could be configured." Start with `--debug` to print the conditions evaluation report, which shows, for example, that `DataSourceAutoConfiguration` matched because `javax.sql.DataSource` is on the classpath.

## Configuration and profiles
Properties come from `application.yml`, environment variables and command-line arguments, in increasing priority. A **profile** such as `dev` loads `application-dev.yml` on top. Keep secrets out of these files and pass them as environment variables.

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

Run the app, then call it from a second terminal:

```bash
./mvnw spring-boot:run
curl localhost:8080/hello
```

Expected output:

```text
{"message":"Hello from Spring Boot"}
```

Restart with `./mvnw spring-boot:run -Dspring-boot.run.profiles=dev` and the same request returns `{"message":"Hello from the dev profile"}`.

## Practice and self-review
1. Start with the environment variable `APP_GREETING=Hi`. Which value wins, and why?
2. Set `server.port: 9090` and confirm it in the startup log.
3. Add Spring Data JPA without a database. Explain the error in one sentence.

## References
- [Spring Boot documentation](https://docs.spring.io/spring-boot/)
- [Externalized configuration](https://docs.spring.io/spring-boot/reference/features/external-config.html)
