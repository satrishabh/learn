**Baseline:** Spring Cloud 2026.0.0 "Paddington" (Spring Cloud Commons, Circuit Breaker, Gateway, Config and OpenFeign 5.1.0), Spring Boot 4.2.0, Resilience4j 2.4.0 through Spring Cloud Circuit Breaker, Java 21. **Who this is for:** developers in microservice teams. The Microservices topic explains the patterns (timeouts, retries, circuit breakers, gateways); this lesson is about the Spring Cloud projects that implement them.

## The release train

Spring Cloud ships as a **release train**: one BOM, `org.springframework.cloud:spring-cloud-dependencies`, that
pins compatible versions of every Spring Cloud project. Each train supports specific Spring Boot lines, and
mixing them is the most common cause of `ClassNotFoundException` at start-up.

| Train | Spring Boot |
|---|---|
| 2026.0.x (Paddington), GA in November 2026 | 4.2.x (its BOM is built against Boot 4.2.0) |
| 2025.1.x (Oakwood) | 4.0.x and 4.1.x |
| 2025.0.x (Northfields) | 3.5.x |

Import the BOM in `dependencyManagement` and declare starters without versions; start.spring.io does this for
you. Names change, so check the compatibility table on spring.io before an upgrade.

## Starter questions

**Q: What problems does Spring Cloud solve?**
The plumbing of distributed systems: externalised configuration (Config), routing at the edge (Gateway), client
side load balancing (LoadBalancer), service discovery (Eureka, Consul, Kubernetes), circuit breakers (Circuit
Breaker over Resilience4j), messaging with binders (Stream), and declarative clients (OpenFeign). Each is a
separate project you add only when needed.

**Q: What is Spring Cloud Config?**
A server that serves configuration from a Git repository, Vault or a database to many services, per application
name and profile. A client adds `spring-cloud-starter-config` and
`spring.config.import=optional:configserver:http://config:8888`. Without `optional:` the client fails at start-up if
the server is unreachable. No `bootstrap.yml` is needed any more; that legacy route requires
`spring-cloud-starter-bootstrap`.

**Q: What is Spring Cloud Gateway?**
An API gateway built on Spring: routes with predicates (path, host, header) and filters (rewrite path, add
headers, rate limit, circuit breaker, retry). It comes in two server flavours: **Server WebFlux**
(`spring-cloud-starter-gateway-server-webflux`, reactive, on Netty) and **Server Web MVC**
(`spring-cloud-starter-gateway-server-webmvc`, servlet, works well with virtual threads). Routes live under
`spring.cloud.gateway.server.webflux.routes` or `spring.cloud.gateway.server.webmvc.routes`.

## Beginner questions

**Q: How does client-side load balancing work?**
The client asks a `ServiceInstanceListSupplier` for instances of a service ID, from discovery or static
configuration, and a load balancer picks one: round robin by default, or random. With a `@LoadBalanced`
`RestClient.Builder`, you call `http://inventory/stock/42` and the host name is resolved to an instance per
request. The worked example uses static instances, so no registry is needed.

**Q: OpenFeign or HTTP interface clients?**
The Spring Cloud OpenFeign documentation calls the project feature-complete, accepting bug fixes and small
community changes only, and suggests migrating to Spring HTTP service clients (`@HttpExchange` interfaces).
For new code, use interface clients with `@ImportHttpServices`; keep Feign where it already works.

**Q: How does Spring Cloud Circuit Breaker relate to Resilience4j?**
It is an abstraction: you call `circuitBreakerFactory.create("inventory").run(supplier, fallback)`, and the
Resilience4j starter (`spring-cloud-starter-circuitbreaker-resilience4j`) provides the implementation. You
configure it with a `Customizer<Resilience4JCircuitBreakerFactory>` or with `resilience4j.*` properties. The
Resilience4j implementation also applies a time limiter, one second by default.

## Intermediate questions

**Q: Explain the circuit breaker states with real numbers.**
**Closed:** calls pass, results are recorded in a sliding window, say the last 4 calls. Once at least the minimum
number of calls has been recorded and the failure rate reaches the threshold, say 50%, it turns **open**: calls
fail at once with `CallNotPermittedException`, and the fallback runs without touching the dependency. After the
wait duration it becomes **half-open** and lets a few trial calls through; success closes it, failure opens it
again. The worked example shows the switch after the fourth failure.

**Q: Eureka or Kubernetes-native discovery?**
On Kubernetes, a `Service` already gives a stable DNS name and load balancing across ready pods, so many teams
call `http://inventory:8080` and use no discovery client at all. Spring Cloud Kubernetes adds discovery and
config from ConfigMaps and Secrets when you need instance lists or reload. Eureka suits fleets outside
Kubernetes. Running Eureka inside Kubernetes duplicates what the platform does.

**Q: How do you refresh configuration without a restart?**
Beans in `@RefreshScope` are rebuilt on the next call after a refresh event, triggered by the `/actuator/refresh`
endpoint, or across many instances by Spring Cloud Bus over Kafka or RabbitMQ. `@ConfigurationProperties` beans
are rebound too. Refresh scope isn't supported in native images. Many teams prefer a rolling restart: it is
simpler to reason about.

**Q: How is tracing done now that Spring Cloud Sleuth is gone?**
Sleuth's last line was for Spring Boot 2. Since Boot 3, tracing is Micrometer Tracing with a bridge (OpenTelemetry
or Brave) and an exporter. Boot 4 adds `spring-boot-starter-opentelemetry`. Instrumented clients such as
`RestClient` and Kafka templates propagate the W3C `traceparent` header, so one trace spans all services.

## Final-round questions

**Q: The gateway is up but every call through it to one service takes 30 seconds and then fails. Walk through it.**
Check the gateway's route metrics and logs for which phase is slow: resolving the instance, connecting or reading.
Typical causes: a stale instance list pointing at dead pods, no connect or response timeout on the route, or
retries multiplying the wait. Set timeouts on the route, a circuit breaker with a fallback, and retries only for
idempotent methods with backoff. Compare with a direct call from inside the cluster to split gateway problems
from service problems.

**Q: Design configuration management for 40 services across three environments.**
Defaults in each service's `application.yml`; environment differences from Config Server backed by Git (reviewed
changes, history and rollback) or from Kubernetes ConfigMaps; secrets only from Vault or the platform's secret
store. Clients import with fail-fast in production, so a service never starts with half its settings, plus
`spring.cloud.config.retry.enabled=true` (Spring Cloud Config 5.1 no longer uses Spring Retry). Validate
properties records. Roll out changes like code, not by hot refresh in production.

**Q: Should a new system adopt the whole Spring Cloud stack?**
No: adopt what solves a problem you have. On Kubernetes, the platform already gives discovery, load balancing
and config, and a service mesh may give retries and mTLS. Then Spring Cloud is often reduced to Gateway, Circuit
Breaker or Framework 7's own `@Retryable` and `@ConcurrencyLimit`, and Stream. Fewer moving parts means fewer
version upgrades along the release train.

## Worked example

A load balancer choosing between two static instances, and a circuit breaker that opens after repeated failures.
Nothing else needs to run. Generate a Spring Boot 4.2 project named `orders` with **HTTP Client**
(`spring-boot-starter-restclient`), **Resilience4J** and **Cloud LoadBalancer**; start.spring.io adds the
`spring-cloud-dependencies` 2026.0.0 BOM. Replace the generated application class.

Save as `src/main/java/com/example/orders/CloudApplication.java`:

```java
package com.example.orders;

import io.github.resilience4j.circuitbreaker.CircuitBreakerConfig;
import io.github.resilience4j.circuitbreaker.CircuitBreakerRegistry;
import io.github.resilience4j.timelimiter.TimeLimiterConfig;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.TreeSet;
import java.util.concurrent.atomic.AtomicInteger;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.cloud.circuitbreaker.resilience4j.Resilience4JCircuitBreakerFactory;
import org.springframework.cloud.circuitbreaker.resilience4j.Resilience4JConfigBuilder;
import org.springframework.cloud.client.circuitbreaker.CircuitBreakerFactory;
import org.springframework.cloud.client.circuitbreaker.Customizer;
import org.springframework.cloud.client.loadbalancer.LoadBalancerClient;
import org.springframework.context.annotation.Bean;

@SpringBootApplication
public class CloudApplication {
    public static void main(String[] args) {
        SpringApplication.run(CloudApplication.class, args).close();
    }

    @Bean
    Customizer<Resilience4JCircuitBreakerFactory> breakerDefaults() {
        return factory -> factory.configureDefault(id -> new Resilience4JConfigBuilder(id)
            .circuitBreakerConfig(CircuitBreakerConfig.custom()
                .slidingWindowSize(4).minimumNumberOfCalls(4)     // judge the last 4 calls
                .failureRateThreshold(50)                         // open at 50% failures
                .waitDurationInOpenState(Duration.ofMinutes(1))
                .build())
            .timeLimiterConfig(TimeLimiterConfig.custom().timeoutDuration(Duration.ofSeconds(2)).build())
            .build());
    }

    @Bean
    ApplicationRunner demo(LoadBalancerClient loadBalancer, CircuitBreakerFactory<?, ?> breakers,
                           CircuitBreakerRegistry registry) {
        return args -> {
            List<String> picks = new ArrayList<>();
            for (int i = 0; i < 4; i++) picks.add(loadBalancer.choose("inventory").getUri().toString());
            boolean alternating = !picks.get(0).equals(picks.get(1)) && picks.get(0).equals(picks.get(2));
            System.out.println("instances used: " + new TreeSet<>(picks) + ", round robin: " + alternating);

            AtomicInteger downstreamCalls = new AtomicInteger();
            for (int call = 1; call <= 6; call++) {
                String stock = breakers.create("inventory").run(
                    () -> {
                        downstreamCalls.incrementAndGet();
                        throw new IllegalStateException("inventory returned 503");
                    },
                    error -> "unknown (" + error.getClass().getSimpleName() + ")");
                System.out.printf("call %d: stock %s, breaker %s, downstream calls %d%n",
                    call, stock, registry.circuitBreaker("inventory").getState(), downstreamCalls.get());
            }
        };
    }
}
```

Save as `src/main/resources/application.properties`:

```properties
spring.cloud.discovery.client.simple.instances.inventory[0].uri=http://localhost:9001
spring.cloud.discovery.client.simple.instances.inventory[1].uri=http://localhost:9002
```

Build with `./mvnw -q package -DskipTests`, then run
`java -jar target/orders-0.0.1-SNAPSHOT.jar --spring.main.banner-mode=off --logging.level.root=off`.

Expected output:

```text
instances used: [http://localhost:9001, http://localhost:9002], round robin: true
call 1: stock unknown (IllegalStateException), breaker CLOSED, downstream calls 1
call 2: stock unknown (IllegalStateException), breaker CLOSED, downstream calls 2
call 3: stock unknown (IllegalStateException), breaker CLOSED, downstream calls 3
call 4: stock unknown (IllegalStateException), breaker OPEN, downstream calls 4
call 5: stock unknown (CallNotPermittedException), breaker OPEN, downstream calls 4
call 6: stock unknown (CallNotPermittedException), breaker OPEN, downstream calls 4
```

The round-robin balancer starts at a random position, so the example prints the set of instances and whether
picks alternated, not the order. The fourth failure filled the window at 100% failures and opened the breaker.
Calls 5 and 6 never reached the dependency: the fallback ran at once, which protects both sides.

## Practise it

**Practice:** Make the supplier succeed from call 3 onwards and predict the states. Then set
`waitDurationInOpenState` to 2 seconds, sleep 3 seconds after call 6, and add calls until the breaker passes
through `HALF_OPEN` back to `CLOSED`. Finally, replace the supplier with a call through a `@LoadBalanced`
`RestClient.Builder` to `http://inventory/stock/1` and explain the error you get with no servers running.

## References
- [Spring Cloud project page and supported versions](https://spring.io/projects/spring-cloud)
- [Spring Cloud Circuit Breaker: Resilience4j](https://docs.spring.io/spring-cloud-circuitbreaker/reference/spring-cloud-circuitbreaker-resilience4j.html)
- [Spring Cloud Commons: LoadBalancer](https://docs.spring.io/spring-cloud-commons/reference/spring-cloud-commons/loadbalancer.html)
- [Spring Cloud Gateway reference](https://docs.spring.io/spring-cloud-gateway/reference/)
- [Spring Cloud Config: client](https://docs.spring.io/spring-cloud-config/reference/client.html)
