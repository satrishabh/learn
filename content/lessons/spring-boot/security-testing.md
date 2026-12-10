**Baseline:** Spring Boot 4.2.0 (Spring Framework 7.1.0, Spring Security 7.2.0) on Java 25; the example also runs
on Java 21.
**Prerequisites:** "REST controllers and validation" in the Spring Web topic and "Spring Data JPA and Flyway" in this topic.

## What you will learn
- How Spring Security's filter chain decides between 401, 403 and your controller, and how to write the rules.
- When CSRF protection can be switched off, and where JWTs fit.
- How to prove the rules with fast `@WebMvcTest` tests, and the import that makes those tests honest.
- What the request metrics show about refused requests.

## The security filter chain
Spring Security runs as servlet filters in front of your controllers. The Spring Boot docs: "If Spring Security is
on the classpath, then web applications are secured by default." There is one user, `user`, whose random password
is printed at WARN level at start-up (`Using generated security password: ...`), with form login or HTTP Basic
depending on the request's `Accept` header. Declare a `SecurityFilterChain` bean to state your own rules, and Spring
Boot's default chain backs off.

```mermaid
flowchart LR
  R["HTTP request"] --> A{"Credentials sent<br/>and valid?"}
  A -->|"none or bad,<br/>and the rule needs a login"| U["401 Unauthorized"]
  A -->|"valid, or not needed"| Z{"First matching rule<br/>allows this user?"}
  Z -->|"no"| F["403 Forbidden"]
  Z -->|"yes"| C["Controller: 200, 201, 400 ..."]
```

- **Rules are checked in order, and the first match wins.** The docs: the `AuthorizationFilter` processes the pairs
  "in the order listed, applying only the first match to the request". Put specific matchers first and finish with
  `anyRequest().authenticated()` (or `denyAll()`), so a new endpoint stays closed until a rule opens it; the docs
  call denying by default "a healthy security practice since it turns the set of rules into an allow list". Put
  `anyRequest()` anywhere but last and start-up fails with `Can't configure requestMatchers after anyRequest`.
- **401** means "who are you?": no credentials, or bad ones. **403** means "I know you, but no": the user lacks
  the role. (A missing CSRF token also gives 403; see the common mistakes.)
- **`hasRole("EDITOR")`** is a shortcut for `hasAuthority` that adds the `ROLE_` prefix, so it checks
  `ROLE_EDITOR`. `hasAuthority("content.manage")` checks the exact string. Mixing the two up is a common cause of a
  surprise 403.
- **CSRF** protects browsers that send session cookies automatically. The docs: "If you are creating a service that
  is used only by non-browser clients, you likely want to disable CSRF protection." Keep it if browsers call the
  API with cookies.
- **Passwords** are stored with an encoder id in front, such as `{bcrypt}`. The example's `{noop}` means
  `NoOpPasswordEncoder`, plain text: fine for a demo user, never for real ones.

For JWTs, don't parse tokens by hand. Add `spring-boot-starter-security-oauth2-resource-server`, call
`http.oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults()))`, and set
`spring.security.oauth2.resourceserver.jwt.issuer-uri`. Spring Security then validates each token's signature
against the issuer's public keys, its `exp` and `nbf` timestamps and its `iss` claim. The example below uses HTTP
Basic only so that it runs without a token issuer.

## Test the rules in slices
| Annotation | What it starts | Use it for |
|---|---|---|
| `@WebMvcTest(LessonController.class)` | Spring MVC, the controllers you name and MVC components; Spring Security when it is on the class path | Status codes, validation, access rules |
| `@DataJpaTest` | JPA and repositories, each test in a transaction rolled back at the end | Queries and mappings |
| `@SpringBootTest` | The whole application | A few end-to-end paths |

- In Spring Boot 4, `@WebMvcTest` is in `org.springframework.boot.webmvc.test.autoconfigure`, and each starter has
  a `-test` companion such as `spring-boot-starter-webmvc-test` and `spring-boot-starter-security-test`.
- Replace services with `@MockitoBean`, Spring Framework's annotation for a Mockito mock in the context.
- `@WithMockUser` runs a test as user `user` with role `ROLE_USER`; `@WithMockUser(roles = "EDITOR")` gives
  `ROLE_EDITOR`.
- `@DataJpaTest` uses an embedded database if one is on the class path. To test against the database you run in
  production, use Testcontainers with `@ServiceConnection`, which defines the connection details the
  auto-configuration then uses.

**The trap.** `@WebMvcTest` scans only controllers and MVC components such as filters and `WebMvcConfigurer`s;
regular `@Component` beans are not scanned, and neither is a `@Configuration` class that declares your
`SecurityFilterChain`. Without `@Import(SecurityConfig.class)` the tests run against Spring Boot's **default**
rules, not yours.

## Observability: what refused requests look like
"Actuator: health, info, metrics, exposure and securing the endpoints" in this topic covers Actuator. One detail
belongs here. Spring MVC records requests as `http.server.requests`, and a request that Spring Security refuses
never reaches a controller, so it isn't tagged with the controller's path. With the worked example running and
`metrics` exposed, the 401 and 403 requests were tagged `uri=UNKNOWN`, while the 201 was tagged `uri=/lessons` (condensed from the JSON the endpoint returned):

```text
status:403  uri=UNKNOWN   method=POST  outcome=CLIENT_ERROR
status:401  uri=UNKNOWN   method=POST  outcome=CLIENT_ERROR
status:201  uri=/lessons  method=POST  outcome=SUCCESS
```

Count refused requests by `status`, not by `uri`.

## Common mistakes
- **No `@Import` of the security configuration in `@WebMvcTest`.** With it removed from this lesson's test, 4 of
  the 5 tests failed: `GET /lessons` got 401 because the default rules require a login, and the POSTs got 403
  because the default chain keeps CSRF on. The learner test still passed, for the wrong reason: CSRF, not the role.
- **`anyRequest()` before other rules.** Start-up fails with `Can't configure requestMatchers after anyRequest`.
- **`hasRole` where the authority has no `ROLE_` prefix**, such as a token scope. Use `hasAuthority`.
- **Turning CSRF off for an application that browsers call with session cookies.**
- **`{noop}` passwords, or users in code, outside a demo.** Use a real user store and a hashing encoder.
- **Dashboards that count 401s and 403s by `uri`.** Refused requests are tagged `UNKNOWN`.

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

Run `./mvnw test`, then start the app with
`./mvnw spring-boot:run` and, from a second terminal:

```bash
B='{"title":"Security"}'; J='Content-Type: application/json'
curl -s -o /dev/null -w "%{http_code}\n" localhost:8080/lessons
curl -s -o /dev/null -w "%{http_code}\n" -X POST localhost:8080/lessons -H "$J" -d "$B"
curl -s -o /dev/null -w "%{http_code}\n" -u asha:pw -X POST localhost:8080/lessons -H "$J" -d "$B"
curl -s -o /dev/null -w "%{http_code}\n" -u ravi:pw -X POST localhost:8080/lessons -H "$J" -d "$B"
curl -s localhost:8080/actuator/health
```

Output on Java 25 (Java 21 prints the same):

```text
200
401
403
201
{"groups":["liveness","readiness"],"status":"UP"}
```

`./mvnw test` reports `Tests run: 5, Failures: 0, Errors: 0, Skipped: 0` on Java 25 and 21. The worked example's
rules are what an interviewer probes with "what is the difference between 401 and 403?", "when can you disable
CSRF?" and "how do you test security rules without starting the whole application?", and they are the starting
point for most Spring APIs you will work on.

## Practice and self-review
- Delete `@Import(SecurityConfig.class)` and run the tests. Which fail, and why does the learner test still pass?
- Move `.anyRequest().authenticated()` above the other matchers. What happens at start-up, and why is that
  helpful?
- Add `management.endpoints.web.exposure.include=health,metrics`, make a few requests, then read
  `/actuator/metrics/http.server.requests?tag=status:403` as `ravi`. Which `uri` value does it show?
- Replace HTTP Basic with a JWT resource server and an `issuer-uri`. Which claims does Spring Security check?
- Explain to a colleague, in two sentences, when an API should answer 401 and when 403.

## References
- [Spring Boot: Spring Security (secured by default, the generated password, form login or HTTP Basic)](https://docs.spring.io/spring-boot/reference/web/spring-security.html)
- [Spring Security: authorize HTTP requests (order, first match, hasRole and hasAuthority, deny by default)](https://docs.spring.io/spring-security/reference/servlet/authorization/authorize-http-requests.html)
- [Spring Security: CSRF, and when to use it](https://docs.spring.io/spring-security/reference/features/exploits/csrf.html)
- [Spring Security: password storage and DelegatingPasswordEncoder ids](https://docs.spring.io/spring-security/reference/features/authentication/password-storage.html)
- [Spring Security: OAuth 2.0 resource server with JWT](https://docs.spring.io/spring-security/reference/servlet/oauth2/resource-server/jwt.html)
- [Spring Security: testing with MockMvc and @WithMockUser](https://docs.spring.io/spring-security/reference/servlet/test/mockmvc/authentication.html)
- [Spring Boot: testing Spring Boot applications (@WebMvcTest, @DataJpaTest, @MockitoBean)](https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html)
- [Spring Boot: Testcontainers and @ServiceConnection](https://docs.spring.io/spring-boot/reference/testing/testcontainers.html)
- [Spring Boot: metrics (http.server.requests)](https://docs.spring.io/spring-boot/reference/actuator/metrics.html)
