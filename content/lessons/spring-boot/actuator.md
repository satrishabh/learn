**Baseline:** Spring Boot 4.2.0 (Spring Framework 7.1.0) on Java 25; the example also runs on Java 21.
**Prerequisites:** "Configuration properties: typed, validated settings and where they come from" and "Security,
testing and observability" in this topic.

## What you will learn
- What Actuator adds to an application, and the two separate settings that decide whether an endpoint can be
  reached: **exposure** and **access**.
- Health: indicators, your own indicator, status codes, details, groups and the liveness and readiness probes.
- Info and metrics: `info.*` properties, the `metrics` endpoint, and a counter of your own.
- How to secure the endpoints with Spring Security, or move them to a separate port.

## What Actuator adds
Add `spring-boot-starter-actuator`, and Spring Boot registers **endpoints**: small read (and some write)
operations for monitoring and managing a running application. Over HTTP, each one is at `/actuator/<id>`; the
`management.endpoints.web.base-path` property changes the prefix. The ones you use most:

| Endpoint | What it gives you |
|---|---|
| `health` | Whether the application and what it depends on are healthy |
| `info` | Information about the application, from contributors such as `env`, `build` and `git` |
| `metrics` | Micrometer meter names, and the measurements of each |
| `prometheus` | Metrics in Prometheus format; needs `micrometer-registry-prometheus` |
| `loggers` | Log levels, which you can change at runtime with a POST of `{"configuredLevel": "DEBUG"}` |
| `env`, `configprops` | Property sources and `@ConfigurationProperties` beans, with values hidden by default |
| `conditions` | The auto-configuration conditions report from "Auto-configuration" in this topic |
| `shutdown`, `heapdump` | Stop the application, or dump the heap: the two endpoints with no access by default |

Some endpoints need something extra: `httpexchanges` needs an `HttpExchangeRepository` bean, `flyway` and
`liquibase` need those libraries, and `startup` needs a `BufferingApplicationStartup`.

## Exposure and access
Two independent questions decide whether a request to an endpoint gets an answer.

**Is it exposed?** Exposure says which endpoints are published over HTTP or JMX. The docs: "By default, only the
health endpoint is exposed over HTTP and JMX." Change it with `management.endpoints.web.exposure.include` and
`exclude` (and the `jmx` equivalents). `*` means every endpoint, and `exclude` takes precedence over `include`.

**What access does it allow?** Access is `none`, `read-only` or `unrestricted`. By default, access to every endpoint
except `shutdown` and `heapdump` is unrestricted. Set one endpoint with `management.endpoint.<id>.access`, the
default with `management.endpoints.access.default`, and a ceiling with `management.endpoints.access.max-permitted`,
which wins over both.

```mermaid
flowchart LR
  R["GET /actuator/metrics"] --> S{"Spring Security:<br/>allowed?"}
  S -->|"no"| A["401 or 403"]
  S -->|"yes"| E{"Exposed over<br/>HTTP?"}
  E -->|"no"| N["404"]
  E -->|"yes"| C{"Access allows<br/>this operation?"}
  C -->|"no"| N2["404"]
  C -->|"yes"| O["The endpoint answers"]
```

## Health
`/actuator/health` aggregates **health indicators**. Spring Boot adds some for you, such as disk space, ping, a
database when there is a `DataSource`, and the liveness and readiness states; `management.health.<key>.enabled`
turns one off. Each reports a status: `UP`, `DOWN`, `OUT_OF_SERVICE` or `UNKNOWN`. By default, `DOWN` and
`OUT_OF_SERVICE` map to HTTP 503, and every other status, including `UP`, to 200, which is what a load balancer or
Kubernetes probe reads.

- **Your own indicator.** Implement `HealthIndicator` (in Spring Boot 4, package
  `org.springframework.boot.health.contributor`) as a bean and return `Health.up()` or `Health.down()` with
  details. Its name is the bean name without the `HealthIndicator` suffix, so `catalogHealthIndicator` reports as
  `catalog`.
- **Details.** `management.endpoint.health.show-details` is `never`, `when-authorized` or `always`, and the default
  is `never`. `show-components` does the same for the list of components and follows `show-details` if unset.
  `when-authorized` with `management.endpoint.health.roles` shows them only to users with those roles.
- **Groups.** `management.endpoint.health.group.<name>.include` creates a group at `/actuator/health/<name>`, with
  its own details settings. Start-up fails if a group includes an indicator that doesn't exist.
- **Probes.** The `liveness` and `readiness` groups, at `/actuator/health/liveness` and `/readiness`, are enabled
  automatically: in 4.2.0, `management.endpoint.health.probes.enabled` defaults to `true`. "Production: Docker,
  native images and Kubernetes" shows how Kubernetes uses them.

## Info and metrics
**Info.** The `build` and `git` contributors are on by default, and appear once `META-INF/build-info.properties` or
`git.properties` is on the class path (the Maven and Gradle plugins can generate the first). The `env` contributor
is off by default. Turn it on with `management.info.env.enabled=true`, and it publishes every `info.*` property.

**Metrics.** `/actuator/metrics` lists meter names, `/actuator/metrics/<name>` shows a meter's measurements and
tags, and `?tag=key:value` narrows it to one tag value. Spring MVC and WebFlux record requests as
`http.server.requests`. For your own, inject Micrometer's `MeterRegistry` and register a meter, as the worked
example does with a counter tagged by topic. For Prometheus, add `micrometer-registry-prometheus` and expose
`prometheus`.

## Securing the endpoints
If Spring Security is on the class path and you haven't defined a `SecurityFilterChain`, Spring Boot secures every
actuator endpoint except `/health`. Once you define your own chain, that auto-configuration backs off and the rules
are yours. `EndpointRequest` (in Spring Boot 4, `org.springframework.boot.security.autoconfigure.actuate.web.servlet`)
builds request matchers for endpoints, such as `toAnyEndpoint()` and `to(...)`.

Other controls:
- **A separate port.** `management.server.port` moves the endpoints to their own port, which you can keep off the
  public network. `-1` turns HTTP endpoints off.
- **Values in `env` and `configprops`** are replaced by `******` unless you set
  `management.endpoint.env.show-values` (or the `configprops` one) to `when-authorized` or `always`.
- **POST endpoints** such as `loggers` and `shutdown` need CSRF handled, or Spring Security answers 403.

The docs are direct: if your application is exposed publicly, secure the endpoints.

## Common mistakes
- **`exposure.include: "*"` on a public port.** It publishes `env`, `beans`, `mappings` and more to anyone who can
  reach the port. Expose what you use, and secure it.
- **`show-details: always`.** Health details can include internals such as disk paths and sizes, as the full
  health output in the worked example does. Use `when-authorized`.
- **A group with the same name as an indicator.** Start-up fails with `HealthContributor with name "catalog"
  clashes with group`, as it did while this lesson's example was being written. Give groups their own names.
- **Checking a dependency in liveness.** If the database is down, restarting the application doesn't help; put
  external checks in readiness, or in neither.
- **Forgetting the exposure.** Adding `micrometer-registry-prometheus` alone doesn't publish `/actuator/prometheus`.
- **A custom metric with an unbounded tag**, such as a user id. Each tag value is tracked separately, as
  `availableTags` in the worked example shows, so the number of series grows with your users.

## Worked example
A web application with Actuator and Spring Security. A custom indicator reports the lesson catalog, a counter
counts lessons opened per topic, health and info stay public, and everything else needs the `OPS` role. Generate a
project with **Spring Web**, **Spring Security** and **Actuator**.

`src/main/java/com/example/learn/CatalogHealthIndicator.java`:

```java
package com.example.learn;

import java.util.Map;
import org.springframework.boot.health.contributor.Health;
import org.springframework.boot.health.contributor.HealthIndicator;
import org.springframework.stereotype.Component;

/** Reported as "catalog": the bean name without the HealthIndicator suffix. */
@Component
class CatalogHealthIndicator implements HealthIndicator {

    private final Map<String, String> lessons = Map.of("java", "Java foundations", "spring-boot", "Spring Boot");

    @Override
    public Health health() {
        if (lessons.isEmpty()) {
            return Health.down().withDetail("reason", "no lessons loaded").build();
        }
        return Health.up().withDetail("lessons", lessons.size()).build();
    }
}
```

`src/main/java/com/example/learn/LessonController.java` counts each lesson opened, tagged with its topic:

```java
package com.example.learn;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

@RestController
class LessonController {

    private final MeterRegistry registry;

    LessonController(MeterRegistry registry) {
        this.registry = registry;
    }

    @GetMapping("/lessons/{topic}")
    String open(@PathVariable String topic) {
        Counter.builder("learn.lessons.opened")
                .description("Lessons opened by learners")
                .tag("topic", topic)
                .register(registry)
                .increment();
        return "Opened a " + topic + " lesson\n";
    }
}
```

`src/main/java/com/example/learn/ActuatorSecurity.java`: one chain for the endpoints, one for the rest of the
application:

```java
package com.example.learn;

import static org.springframework.security.config.Customizer.withDefaults;

import org.springframework.boot.health.actuate.endpoint.HealthEndpoint;
import org.springframework.boot.actuate.info.InfoEndpoint;
import org.springframework.boot.security.autoconfigure.actuate.web.servlet.EndpointRequest;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
class ActuatorSecurity {

    @Bean
    @Order(1)
    SecurityFilterChain actuator(HttpSecurity http) throws Exception {
        http.securityMatcher(EndpointRequest.toAnyEndpoint());
        http.authorizeHttpRequests(requests -> requests
                .requestMatchers(EndpointRequest.to(HealthEndpoint.class, InfoEndpoint.class)).permitAll()
                .anyRequest().hasRole("OPS"));
        http.httpBasic(withDefaults());
        return http.build();
    }

    @Bean
    @Order(2)
    SecurityFilterChain app(HttpSecurity http) throws Exception {
        http.authorizeHttpRequests(requests -> requests.anyRequest().permitAll());
        return http.build();
    }
}
```

`src/main/resources/application.yml`. The `ops` user's password comes from an environment variable, so it stays
out of the repository:

```yaml
management:
  endpoints:
    web:
      exposure:
        include: health, info, metrics
  endpoint:
    health:
      show-details: when-authorized
      roles: OPS
      group:
        content:
          include: catalog
          show-details: when-authorized
          roles: OPS
  info:
    env:
      enabled: true

info:
  app:
    name: Learn
    description: Lessons, learners and progress

spring:
  security:
    user:
      name: ops
      password: ${OPS_PASSWORD}
      roles: OPS
```

Build and start it with a password for this local run:

```bash
./mvnw package -DskipTests
OPS_PASSWORD=local-demo java -jar target/learn-0.0.1-SNAPSHOT.jar
```

Then, from another terminal:

```bash
echo "# anonymous"
curl -s localhost:8080/actuator/health; echo
curl -s localhost:8080/actuator/info; echo
curl -s -o /dev/null -w "metrics: HTTP %{http_code}\n" localhost:8080/actuator/metrics
curl -s -o /dev/null -w "env: HTTP %{http_code}\n" localhost:8080/actuator/env
echo "# as ops"
curl -s -u ops:local-demo localhost:8080/actuator/health/content; echo
curl -s localhost:8080/lessons/java
curl -s localhost:8080/lessons/java
curl -s localhost:8080/lessons/spring-boot
curl -s -u ops:local-demo "localhost:8080/actuator/metrics/learn.lessons.opened"; echo
curl -s -u ops:local-demo "localhost:8080/actuator/metrics/learn.lessons.opened?tag=topic:java"; echo
```

Output on Java 25 (Java 21 prints the same):

```text
# anonymous
{"groups":["content","liveness","readiness"],"status":"UP"}
{"app":{"name":"Learn","description":"Lessons, learners and progress"}}
metrics: HTTP 401
env: HTTP 404
# as ops
{"components":{"catalog":{"details":{"lessons":2},"status":"UP"}},"status":"UP"}
Opened a java lesson
Opened a java lesson
Opened a spring-boot lesson
{"availableTags":[{"tag":"topic","values":["spring-boot","java"]}],"description":"Lessons opened by learners","measurements":[{"statistic":"COUNT","value":3.0}],"name":"learn.lessons.opened"}
{"availableTags":[],"description":"Lessons opened by learners","measurements":[{"statistic":"COUNT","value":2.0}],"name":"learn.lessons.opened"}
```

What happened:
- **Anonymous health** shows the status and the group names only, because details are `when-authorized`. The
  `liveness` and `readiness` groups are there without any configuration.
- **Info** publishes the `info.*` properties because the `env` contributor is on.
- **Metrics** is exposed but needs the `OPS` role, so an anonymous call gets 401. **Env** isn't exposed, so it
  is 404 for everyone.
- **As `ops`**, the `content` group shows the `catalog` indicator with its details. (The full `/actuator/health`
  also lists `diskSpace` with byte counts, `ping`, `ssl` and the probe states; it is left out here because those
  numbers differ on every machine.)
- **The counter** saw three requests across two topics; `?tag=topic:java` narrows it to the two `java` ones, so
  both calls for `java` were counted on the same counter.

## Practice and self-review
- Make `CatalogHealthIndicator` report `DOWN` when the catalog is empty, and check the HTTP status of
  `/actuator/health`.
- Expose `loggers`, then change the level of `com.example.learn` to `DEBUG` with a POST as `ops`. What did you have
  to do about CSRF?
- Move the endpoints to `management.server.port: 9090`. Which URL still answers on 8080?
- Add `micrometer-registry-prometheus`, expose `prometheus`, and find `learn.lessons.opened` in its output. How was
  the name written?

## References
- [Spring Boot: Actuator endpoints (exposure, access, security, health, info, the endpoint list)](https://docs.spring.io/spring-boot/reference/actuator/endpoints.html)
- [Spring Boot: enabling production-ready features (the starter)](https://docs.spring.io/spring-boot/reference/actuator/enabling.html)
- [Spring Boot: monitoring and management over HTTP (base path, management port)](https://docs.spring.io/spring-boot/reference/actuator/monitoring.html)
- [Spring Boot: metrics (the metrics endpoint, http.server.requests, registering meters)](https://docs.spring.io/spring-boot/reference/actuator/metrics.html)
- [Spring Boot: loggers endpoint](https://docs.spring.io/spring-boot/reference/actuator/loggers.html)
- [Spring Boot: common application properties (management.endpoint.health.probes.enabled and the rest)](https://docs.spring.io/spring-boot/appendix/application-properties/index.html)
- [Spring Boot how-to: Actuator](https://docs.spring.io/spring-boot/how-to/actuator.html)
