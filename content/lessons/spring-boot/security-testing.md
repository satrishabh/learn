**Baseline:** Spring Boot 4.2.0 (Spring Framework 7.1, Spring Security 7.2), Java 21.
**Prerequisites:** *REST controllers and validation* and *Spring Data JPA and Flyway*.

## What you will learn
You will lock an API down with a `SecurityFilterChain`, prove the rules with fast `@WebMvcTest` tests, and see
what Actuator and Micrometer tell you about a running service.

## The security filter chain
Spring Security runs as servlet filters in front of your controllers. Add the starter and every endpoint
needs a login, with a generated password printed in the log. Declare a `SecurityFilterChain` bean to state
your own rules.

- Rules are checked **in order, and the first match wins**. Put specific matchers first and finish with
  `anyRequest().authenticated()`, so a new endpoint stays closed until you open it.
- **401** means "who are you?": no credentials, or bad ones. **403** means "I know you, but no": the user lacks
  the role.
- `hasRole("EDITOR")` checks for the authority `ROLE_EDITOR`. `hasAuthority("content.manage")` checks the exact
  string, which suits scopes in a token. Mixing the two up is a common cause of a surprise 403.
- CSRF protection guards browsers that send session cookies automatically. A stateless API that reads a token
  from the `Authorization` header can disable it. Keep it if you authenticate with cookies.

For JWTs, don't hand-roll the parsing. Add `spring-boot-starter-security-oauth2-resource-server`, call
`http.oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults()))`, and set
`spring.security.oauth2.resourceserver.jwt.issuer-uri`. Spring then checks the signature, expiry and issuer
on every request. The example below uses HTTP Basic only so that it runs without a token issuer.

## Test the rules in slices
| Annotation | What it starts | Use it for |
|---|---|---|
| `@WebMvcTest(LessonController.class)` | MVC and security filters; no services, no database | Status codes, validation, access rules |
| `@DataJpaTest` | JPA and repositories; each test rolled back | Queries and mappings |
| `@SpringBootTest` | The whole application | A few end-to-end paths |

In Spring Boot 4 each starter has a `-test` companion, such as `spring-boot-starter-webmvc-test` and
`spring-boot-starter-security-test`. `@WebMvcTest` lives in `org.springframework.boot.webmvc.test.autoconfigure`.
Replace services with `@MockitoBean`, and fake a signed-in user with `@WithMockUser(roles = "EDITOR")`.

The trap: `@WebMvcTest` doesn't scan `@Configuration` classes. Without `@Import(SecurityConfig.class)` your
tests run against Spring Boot's **default** rules, not yours, and pass or fail for the wrong reasons.

For database tests, prefer Testcontainers with `@ServiceConnection` to an in-memory database. H2 accepts some
SQL that PostgreSQL rejects, and the reverse.

## Observability: Actuator and Micrometer
Add `spring-boot-starter-actuator`. Only `/actuator/health` is exposed over HTTP by default. Expose more with
`management.endpoints.web.exposure.include`, and keep everything except health behind authentication.
Micrometer times every request as `http.server.requests`, tagged with method, URI, status, outcome, exception
and error. A request that Spring Security refuses never reaches a controller, so it is tagged `uri=UNKNOWN`
rather than `/lessons`: filter dashboards on `status`, not on `uri`, to count 401s and 403s. Add
`micrometer-registry-prometheus` for a Prometheus endpoint, or `spring-boot-starter-opentelemetry` to export
traces and metrics over OTLP.

## Worked example
Generate a Spring Boot 4.2 project with **Spring Web**, **Validation**, **Spring Security** and **Actuator**.
Save as `src/main/java/com/example/sec/Lessons.java`:

```java
package com.example.sec;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import java.net.URI;
import java.util.List;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.ResponseEntity;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.provisioning.InMemoryUserDetailsManager;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.web.bind.annotation.*;

record LessonRequest(@NotBlank String title) {}

@RestController
@RequestMapping("/lessons")
class LessonController {
    @GetMapping
    List<String> list() { return List.of("Bootstrap a project", "REST controllers and validation"); }

    @PostMapping
    ResponseEntity<String> create(@Valid @RequestBody LessonRequest request) {
        return ResponseEntity.created(URI.create("/lessons/3")).body(request.title());
    }
}

@Configuration
class SecurityConfig {
    @Bean
    SecurityFilterChain api(HttpSecurity http) throws Exception {
        http
            .csrf(csrf -> csrf.disable())                 // stateless API: no session cookies to forge
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(auth -> auth
                .requestMatchers("/actuator/health/**").permitAll()
                .requestMatchers(HttpMethod.GET, "/lessons/**").permitAll()
                .requestMatchers(HttpMethod.POST, "/lessons/**").hasRole("EDITOR")
                .anyRequest().authenticated())            // closed by default
            .httpBasic(Customizer.withDefaults());
        return http.build();
    }

    @Bean
    InMemoryUserDetailsManager users() {                 // demo users only
        return new InMemoryUserDetailsManager(
            User.withUsername("asha").password("{noop}pw").roles("LEARNER").build(),
            User.withUsername("ravi").password("{noop}pw").roles("EDITOR").build());
    }
}
```

Save as `src/test/java/com/example/sec/LessonSecurityTest.java`:

```java
package com.example.sec;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(LessonController.class)
@Import(SecurityConfig.class)
class LessonSecurityTest {
    @Autowired MockMvc mvc;

    void postLesson(String json, int expected) throws Exception {
        mvc.perform(post("/lessons").contentType(MediaType.APPLICATION_JSON).content(json))
            .andExpect(status().is(expected));
    }

    @Test void anyoneCanRead() throws Exception { mvc.perform(get("/lessons")).andExpect(status().isOk()); }
    @Test void anonymousGets401() throws Exception { postLesson("{\"title\":\"Security\"}", 401); }
    @Test @WithMockUser(roles = "LEARNER") void learnerGets403() throws Exception { postLesson("{\"title\":\"Security\"}", 403); }
    @Test @WithMockUser(roles = "EDITOR") void editorCreates() throws Exception { postLesson("{\"title\":\"Security\"}", 201); }
    @Test @WithMockUser(roles = "EDITOR") void blankTitleGets400() throws Exception { postLesson("{\"title\":\"\"}", 400); }
}
```

Run `./mvnw test`, and the report shows `Tests run: 5, Failures: 0`. Then start the app with
`./mvnw spring-boot:run` and, from a second terminal:

```bash
B='{"title":"Security"}'; J='Content-Type: application/json'
curl -s -o /dev/null -w "%{http_code}\n" localhost:8080/lessons
curl -s -o /dev/null -w "%{http_code}\n" -X POST localhost:8080/lessons -H "$J" -d "$B"
curl -s -o /dev/null -w "%{http_code}\n" -u asha:pw -X POST localhost:8080/lessons -H "$J" -d "$B"
curl -s -o /dev/null -w "%{http_code}\n" -u ravi:pw -X POST localhost:8080/lessons -H "$J" -d "$B"
curl -s localhost:8080/actuator/health
```

Expected output:

```text
200
401
403
201
{"groups":["liveness","readiness"],"status":"UP"}
```

## Practice and self-review
- Delete `@Import(SecurityConfig.class)` and run the tests. Which fail, and why does the anonymous POST now get 403?
- Move `.anyRequest().authenticated()` above the other matchers. What happens at startup, and why is that helpful?
- Add `management.endpoints.web.exposure.include=health,metrics`, make a few requests, then read
  `/actuator/metrics/http.server.requests?tag=status:403` as `ravi`. What does `COUNT` show?
- Explain to a colleague, in two sentences, when an API should answer 401 and when 403.

## References
- [Spring Security: authorize HTTP requests](https://docs.spring.io/spring-security/reference/servlet/authorization/authorize-http-requests.html)
- [Spring Security: testing with MockMvc](https://docs.spring.io/spring-security/reference/servlet/test/mockmvc/index.html)
- [Spring Boot: testing](https://docs.spring.io/spring-boot/reference/testing/index.html)
- [Spring Boot: Actuator endpoints](https://docs.spring.io/spring-boot/reference/actuator/endpoints.html)
