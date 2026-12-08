**Baseline:** Spring Boot 4.2.0 (Spring Framework 7.1, Spring Security 7.2), Java 21. **Prerequisites:**
"Hibernate relationships and query behaviour", and the Spring Boot topic up to *Security, testing and
observability*.

## What you will learn
You will build the task service that the capstone's frontend calls. It has clear layers, configuration that
changes per environment without code changes, access rules that stop one user reading another's tasks, a
message consumer that survives duplicate delivery, and health reporting that shows when a dependency fails.

## Layers and dependency injection
Give each layer one job:

| Layer | Knows about | Must not |
|---|---|---|
| Controller | HTTP: paths, status codes, request bodies | Hold business rules |
| Service | Business rules, transactions, who may do what | Build HTTP responses or SQL |
| Repository | Persistence | Decide access or business rules |

Spring creates each bean once and passes it the collaborators its **constructor** declares. Constructor
injection makes dependencies explicit and lets a unit test call `new TaskService(fakeRepository, settings)`
without Spring. A class with a single constructor needs no `@Autowired`. Field injection hides dependencies and
makes such tests awkward.

## Configuration, profiles and secrets
Bind related settings to a record with `@ConfigurationProperties(prefix = "tasks")`, so `tasks.max-per-owner`
arrives as a typed `int`, not a string you parse yourself. A **profile** adds a layer on top:
`--spring.profiles.active=dev` loads `application-dev.properties` after `application.properties`. Tests override
values in place, as `@SpringBootTest(properties = ...)` does below.

Credentials never go in these files or in the image. Pass them at run time from a secret store, as environment
variables such as `SPRING_DATASOURCE_PASSWORD`. A profile-specific file with production passwords, committed
"just for now", is how secrets leak.

## Authentication, authorisation and owner checks
**Authentication** answers "who are you?" Failing it gives `401`. **Authorisation** answers "may you do this?"
Role rules in the `SecurityFilterChain` decide which endpoints a user can call. They can't tell whether task 7
belongs to Asha. That **object-level** check belongs in the service, on every lookup:
`findByIdAndOwner(id, owner)`, not `findById(id)` followed by an `if` someone may forget.

For another user's task, answer `404`, exactly as for a missing one. A `403` would confirm that the ID exists, so
an attacker could probe IDs. OWASP ranks broken object-level authorisation first in its API Security Top 10.

With tokens, both halves still apply. The resource server verifies the token's signature, expiry and issuer,
and your rules decide what the verified user may do. Test denials as carefully as successes: anonymous,
another user, invalid input.

## Duplicate messages and operational visibility
Brokers such as Kafka deliver **at least once**, so a consumer will sometimes see an event twice. Make the
handler **idempotent**: every event carries an ID, and the consumer records processed IDs and skips repeats.
In production, store the ID in a table with a unique key, in the same transaction as the business change. For
an external action such as an email, pass the event ID on as an idempotency key. Make failures visible too:
retry a few times, then send the message to a dead-letter topic and alert on it.

Actuator's `/actuator/health` combines every `HealthIndicator`, and answers `503` when one is `DOWN`. Show
component details only to operators (`show-details=when-authorized`), and keep every other Actuator endpoint
behind a role. Micrometer's `http.server.requests` metric gives latency and error rates per endpoint. One trap:
the **liveness** probe must not depend on a database or broker. If it did, one outage would make Kubernetes
restart every replica at once.

## Worked example
Generate a Spring Boot 4.2 project named `tasks`, package `com.example.tasks`, with **Spring Web**,
**Validation**, **Spring Security** and **Actuator**. Add `@ConfigurationPropertiesScan` to the generated
`TasksApplication` class. Save as `src/main/java/com/example/tasks/TaskService.java`:

```java
package com.example.tasks;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.net.URI;
import java.security.Principal;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.health.contributor.Health;
import org.springframework.boot.health.contributor.HealthIndicator;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.provisioning.InMemoryUserDetailsManager;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.stereotype.Component;
import org.springframework.stereotype.Repository;
import org.springframework.stereotype.Service;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

record Task(long id, String owner, String title) {}

record TaskRequest(@NotBlank @Size(max = 100) String title) {}

record TaskDue(String eventId, long taskId, String owner) {}

@ConfigurationProperties(prefix = "tasks")
record TaskSettings(int maxPerOwner) {}

interface TaskRepository {
    Task save(String owner, String title);
    Optional<Task> findByIdAndOwner(long id, String owner);   // the owner is part of every lookup
    List<Task> findByOwner(String owner);
}

@Repository
class InMemoryTaskRepository implements TaskRepository {
    private final Map<Long, Task> tasks = new ConcurrentHashMap<>();
    private final AtomicLong ids = new AtomicLong();

    public Task save(String owner, String title) {
        Task task = new Task(ids.incrementAndGet(), owner, title);
        tasks.put(task.id(), task);
        return task;
    }

    public Optional<Task> findByIdAndOwner(long id, String owner) {
        return Optional.ofNullable(tasks.get(id)).filter(t -> t.owner().equals(owner));
    }

    public List<Task> findByOwner(String owner) {
        return tasks.values().stream().filter(t -> t.owner().equals(owner)).toList();
    }
}

@Service
class TaskService {
    private final TaskRepository repository;
    private final TaskSettings settings;

    TaskService(TaskRepository repository, TaskSettings settings) {   // constructor injection
        this.repository = repository;
        this.settings = settings;
    }

    synchronized Task create(String owner, String title) {   // a database would use a constraint or a lock
        if (repository.findByOwner(owner).size() >= settings.maxPerOwner()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "task limit reached");
        }
        return repository.save(owner, title.strip());
    }

    Task get(long id, String owner) {
        // Someone else's task answers exactly like a missing one: 404, so IDs can't be probed.
        return repository.findByIdAndOwner(id, owner)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }
}

@RestController
@RequestMapping("/api/tasks")
class TaskController {
    private final TaskService service;

    TaskController(TaskService service) { this.service = service; }

    @PostMapping
    ResponseEntity<Task> create(@Valid @RequestBody TaskRequest request, Principal user) {
        Task task = service.create(user.getName(), request.title());
        return ResponseEntity.created(URI.create("/api/tasks/" + task.id())).body(task);
    }

    @GetMapping("/{id}")
    Task get(@PathVariable long id, Principal user) { return service.get(id, user.getName()); }
}

/** Consumes "task due" events. The broker may deliver an event more than once. */
@Component
class TaskDueConsumer {
    private final Set<String> processed = ConcurrentHashMap.newKeySet();  // a table in production
    final AtomicInteger remindersSent = new AtomicInteger();

    void onTaskDue(TaskDue event) {
        if (!processed.add(event.eventId())) return;       // seen before: do nothing
        remindersSent.incrementAndGet();                    // stands in for sending the reminder
    }
}

/** Reports whether the message broker is reachable; a real check would ping it. */
@Component("broker")
class BrokerHealth implements HealthIndicator {
    final AtomicBoolean reachable = new AtomicBoolean(true);

    @Override
    public Health health() {
        return reachable.get() ? Health.up().build() : Health.down().withDetail("broker", "unreachable").build();
    }
}

@Configuration
class SecurityConfig {
    @Bean
    SecurityFilterChain api(HttpSecurity http) throws Exception {
        http
            .csrf(csrf -> csrf.disable())                   // stateless API, no session cookies
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(auth -> auth
                .requestMatchers("/actuator/health/**").permitAll()
                .requestMatchers("/actuator/**").hasRole("OPS")
                .anyRequest().authenticated())
            .httpBasic(Customizer.withDefaults());
        return http.build();
    }

    @Bean
    InMemoryUserDetailsManager users() {                    // demo users; use a token issuer in production
        return new InMemoryUserDetailsManager(
            User.withUsername("asha").password("{noop}pw").roles("USER").build(),
            User.withUsername("ravi").password("{noop}pw").roles("USER").build(),
            User.withUsername("ops").password("{noop}pw").roles("OPS").build());
    }
}
```

Add to `src/main/resources/application.properties`:

```properties
tasks.max-per-owner=50
management.endpoint.health.show-details=when-authorized
management.endpoint.health.roles=OPS
```

Save the tests as `src/test/java/com/example/tasks/TaskServiceTest.java`:

```java
package com.example.tasks;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest(properties = "tasks.max-per-owner=2")   // test configuration overrides the default of 50
@AutoConfigureMockMvc
class TaskServiceTest {
    @Autowired MockMvc mvc;
    @Autowired TaskDueConsumer consumer;
    @Autowired BrokerHealth broker;

    String create(String owner, String title, int expectedStatus) throws Exception {
        return mvc.perform(post("/api/tasks").with(user(owner))
                .contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"" + title + "\"}"))
            .andExpect(status().is(expectedStatus))
            .andReturn().getResponse().getHeader("Location");
    }

    @Test
    void anonymousCallerGets401() throws Exception {
        mvc.perform(get("/api/tasks/1")).andExpect(status().isUnauthorized());
    }

    @Test
    void ownerReadsOwnTask() throws Exception {
        String location = create("asha", "Write tests", 201);
        mvc.perform(get(location).with(user("asha")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.owner").value("asha"));
    }

    @Test
    void otherUsersTaskLooksMissing() throws Exception {
        String location = create("meera", "Private plan", 201);
        mvc.perform(get(location).with(user("ravi"))).andExpect(status().isNotFound());
    }

    @Test
    void blankTitleGets400() throws Exception {
        create("kiran", " ", 400);
    }

    @Test
    void limitComesFromConfiguration() throws Exception {
        create("dev", "one", 201);
        create("dev", "two", 201);
        create("dev", "three", 409);
    }

    @Test
    void duplicateEventSendsOneReminder() {
        int before = consumer.remindersSent.get();
        TaskDue event = new TaskDue("evt-42", 1, "asha");
        consumer.onTaskDue(event);
        consumer.onTaskDue(event);                          // redelivered by the broker
        assertThat(consumer.remindersSent.get() - before).isEqualTo(1);
    }

    @Test
    void brokerOutageShowsInHealth() throws Exception {
        broker.reachable.set(false);
        try {
            mvc.perform(get("/actuator/health")).andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.status").value("DOWN"));
            mvc.perform(get("/actuator/health").with(user("ops").roles("OPS")))
                .andExpect(jsonPath("$.components.broker.details.broker").value("unreachable"));
        } finally {
            broker.reachable.set(true);
        }
    }
}
```

Run `./mvnw test`. Expected output, near the end (your times will differ):

```text
[INFO] Tests run: 7, Failures: 0, Errors: 0, Skipped: 0, Time elapsed: 9.717 s -- in com.example.tasks.TaskServiceTest
[INFO] Tests run: 7, Failures: 0, Errors: 0, Skipped: 0
[INFO] BUILD SUCCESS
```

Five tests cover the rejections, and only one the happy path. The broker test checks both views of health:
anonymous callers see only `DOWN` and a `503`, while an operator also sees which component failed and why.

## Practice and self-review
- Remove `.filter(t -> t.owner().equals(owner))` from the repository and run the tests. Which one fails, with
  which status? What would that bug mean in production?
- Replace HTTP Basic with a JWT resource server, as in *Security, testing and observability*. Which tests change,
  and which stay the same?
- Add `application-dev.properties` with `tasks.max-per-owner=5`, and start the app with the `dev` profile. How do
  you confirm which value it uses?
- Add a `DELETE /api/tasks/{id}`. Write its tests for the owner, another user and an anonymous caller first.
- The reminder must survive a restart. Design the `processed_event` table, and explain why the insert and the
  business change must share one transaction.

## References
- [Spring Boot: externalized configuration](https://docs.spring.io/spring-boot/reference/features/external-config.html)
- [Spring Security: authorize HTTP requests](https://docs.spring.io/spring-security/reference/servlet/authorization/authorize-http-requests.html)
- [Spring Boot: Actuator endpoints and health](https://docs.spring.io/spring-boot/reference/actuator/endpoints.html)
- [OWASP API Security Top 10 (2023)](https://owasp.org/API-Security/editions/2023/en/0x11-t10/)
