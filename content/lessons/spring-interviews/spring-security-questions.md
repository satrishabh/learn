**Baseline:** Spring Boot 4.2.0 (Spring Security 7.2, Spring Framework 7.1), Java 21. **Who this is for:** developers who have configured a `SecurityFilterChain` and need to explain how it works. The Spring Boot topic's *Security, testing and observability* lesson covers the first rules, 401 versus 403, and `@WithMockUser` tests.

## How a request is secured

Spring Boot registers a `DelegatingFilterProxy` with the servlet container. It hands each request to
`FilterChainProxy`, which picks the **first** `SecurityFilterChain` whose `securityMatcher` matches, and runs that
chain's filters in a fixed order. Authentication filters (bearer token, form login, HTTP Basic) turn credentials
into an `Authentication` and store it in the `SecurityContextHolder`, a thread-local by default.
`ExceptionTranslationFilter` turns an `AuthenticationException` into a 401 challenge and an
`AccessDeniedException` into a 403. `AuthorizationFilter` comes last and applies your `authorizeHttpRequests`
rules.

Spring Security 7 removed the old styles you still see in blog posts: `and()` chaining (only the lambda DSL is
left), `authorizeRequests` (use `authorizeHttpRequests`), and `AntPathRequestMatcher` and `MvcRequestMatcher`
(replaced by `PathPatternRequestMatcher`). It added multi-factor authentication support, and Spring Authorization
Server is now part of Spring Security.

## Starter questions

**Q: What is the difference between authentication and authorisation?**
Authentication establishes who the caller is: a password, a session, a token. Authorisation decides what that
caller may do: a URL rule, a method rule or a domain check. Failing the first gives 401, failing the second 403.

**Q: What is a `SecurityFilterChain`?**
A bean that holds an ordered list of security filters and the request matcher it applies to. One application
can have several, for example one stateless chain for `/api/**` with JWTs and one for the web UI with form login
and sessions. Give them `@Order` and a `securityMatcher`, or the first one swallows every request.

**Q: How should passwords be stored?**
With a slow, salted, adaptive hash. `PasswordEncoderFactories.createDelegatingPasswordEncoder()` stores the
algorithm as a prefix, such as `{bcrypt}`, so you can move to a stronger algorithm later while old hashes still
verify. Never use a fast hash such as SHA-256 alone, and never encrypt passwords reversibly.

## Beginner questions

**Q: How does a JWT resource server validate a token?**
Set `spring.security.oauth2.resourceserver.jwt.issuer-uri`. Spring reads the issuer's metadata to find its JWK
set URL, then for each request it checks the signature against the issuer's public keys, plus expiry, not-before and
issuer. The `scope` or `scp` claim becomes authorities prefixed `SCOPE_`, so a rule says
`hasAuthority("SCOPE_reports.read")`. No call to the issuer per request is needed, which is why JWTs scale, and
also why a JWT can't be revoked before it expires; keep lifetimes short.

**Q: When do you need CSRF protection?**
When the browser sends credentials automatically, which means session cookies. A forged form on another site
would ride on them. An API that takes a bearer token from the `Authorization` header is not exposed, because the
attacker's page can't add that header. A single-page app that uses cookies keeps CSRF on; Spring Security 7 adds
`csrf.spa()` for that setup.

**Q: How do you allow a front end on another origin?**
Configure CORS with `http.cors(...)` and a `CorsConfigurationSource` bean listing exact origins, methods and
headers. The browser's preflight `OPTIONS` request carries no credentials, so CORS must be handled inside the
security chain, before authorisation rejects it. Never combine `allowCredentials(true)` with a wildcard origin.

**Q: What is method security?**
`@EnableMethodSecurity` turns on `@PreAuthorize`, `@PostAuthorize`, `@PreFilter` and `@PostFilter`, evaluated by an
interceptor around the bean. `@PreAuthorize("hasAuthority('SCOPE_reports.admin')")` guards one operation wherever
it is called from, which URL rules can't. It works through a proxy, so self-invocation skips it.

## Intermediate questions

**Q: Your identity provider puts roles in a `roles` claim. How do you map them?**
Customise the `JwtAuthenticationConverter`: give it a `JwtGrantedAuthoritiesConverter` with
`setAuthoritiesClaimName("roles")` and `setAuthorityPrefix("ROLE_")`, and expose it as a bean. Then
`hasRole("ADMIN")` works. Test it with a token that has the claim and one that doesn't.

**Q: The security context is empty inside an `@Async` method. Why?**
`SecurityContextHolder` uses a thread-local, and the async method runs on another thread. Wrap the executor in
`DelegatingSecurityContextAsyncTaskExecutor`, or pass the user ID explicitly as a parameter, which is often
clearer. The same applies to any executor you create yourself.

**Q: JWT or opaque token with introspection?**
A JWT is checked locally: fast, no network hop, but valid until it expires. An opaque token is checked by calling
the issuer's introspection endpoint, which allows instant revocation at the cost of latency and a dependency on
every request. Many systems use short-lived JWTs (minutes) with refresh tokens, and introspection only where
instant revocation matters.

## Final-round questions

**Q: Design authentication for a React single-page app and its Spring API.**
Prefer the backend-for-frontend pattern: a Spring server application does the OAuth2 login with
`oauth2Login()`, keeps tokens on the server, and gives the browser an `HttpOnly`, `Secure`, `SameSite` session
cookie. The browser never holds a token that JavaScript could leak. Keep CSRF on, because cookies are back. The
BFF relays calls to resource servers with the user's access token. A token in `localStorage` is the design to
argue against.

**Q: A user's role was removed, but they kept access for an hour. What happened, and what do you change?**
The API trusts self-contained JWTs, and the token issued before the change stayed valid until expiry. Options:
shorten access-token lifetime and rely on refresh, which re-checks roles; check fine-grained permissions against
your own database at the method level; or use introspection for sensitive operations. State the trade-off: each
option adds load or latency in exchange for faster revocation.

**Q: How do you prove the security rules are right and stay right?**
Slice tests for every rule, including the negative cases: anonymous gets 401, the wrong scope gets 403, the right
scope succeeds. Use `jwt()` from `spring-security-test` with MockMvc to fake tokens with chosen scopes. End the
rules with `anyRequest().authenticated()` so a new endpoint is closed by default, and review rule order: the
first match wins.

## Worked example

A JWT resource server with a URL rule, a method rule and the token's subject. To run without an identity
provider, the application generates its own RSA key pair and writes two demo tokens to files at start-up,
standing in for an authorization server. Generate a Spring Boot 4.2 project named `reports` with **Spring Web**
and **OAuth2 Resource Server** (`spring-boot-starter-security-oauth2-resource-server`).

Save as `src/main/java/com/example/reports/Reports.java`:

```java
package com.example.reports;

import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.source.ImmutableJWKSet;
import jakarta.annotation.PostConstruct;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.interfaces.RSAPrivateKey;
import java.security.interfaces.RSAPublicKey;
import java.time.Instant;
import java.util.List;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.stereotype.Component;
import org.springframework.web.bind.annotation.*;

@RestController
class ReportController {
    @GetMapping("/reports")
    List<String> list() { return List.of("q3-revenue", "q3-churn"); }

    @GetMapping("/me")
    String me(@AuthenticationPrincipal Jwt jwt) { return jwt.getSubject(); }

    @DeleteMapping("/reports/{id}")
    @PreAuthorize("hasAuthority('SCOPE_reports.admin')")
    ResponseEntity<Void> delete(@PathVariable String id) { return ResponseEntity.noContent().build(); }
}

@Configuration
@EnableMethodSecurity
class SecurityConfig {
    // Demo only: a real resource server gets the public key from its issuer (spring.security.oauth2.resourceserver.jwt.issuer-uri).
    private final KeyPair keys = generate();

    @Bean
    SecurityFilterChain api(HttpSecurity http) throws Exception {
        http
            .csrf(csrf -> csrf.disable())                     // tokens in headers, no session cookies
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(auth -> auth
                .requestMatchers("/reports/**").hasAuthority("SCOPE_reports.read")
                .anyRequest().authenticated())
            .oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults()));
        return http.build();
    }

    @Bean
    JwtDecoder jwtDecoder() {
        return NimbusJwtDecoder.withPublicKey((RSAPublicKey) keys.getPublic()).build();
    }

    @Bean
    JwtEncoder jwtEncoder() {
        RSAKey key = new RSAKey.Builder((RSAPublicKey) keys.getPublic()).privateKey((RSAPrivateKey) keys.getPrivate()).build();
        return new NimbusJwtEncoder(new ImmutableJWKSet<>(new JWKSet(key)));
    }

    private static KeyPair generate() {
        try {
            KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
            generator.initialize(2048);
            return generator.generateKeyPair();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}

@Component
class DemoTokens {                                        // stands in for an authorization server
    private final JwtEncoder encoder;
    DemoTokens(JwtEncoder encoder) { this.encoder = encoder; }

    @PostConstruct
    void write() throws Exception {
        Files.writeString(Path.of("reader.jwt"), token("asha", "reports.read"));
        Files.writeString(Path.of("admin.jwt"), token("ravi", "reports.read reports.admin"));
    }

    private String token(String subject, String scope) {
        JwtClaimsSet claims = JwtClaimsSet.builder()
            .subject(subject).claim("scope", scope).expiresAt(Instant.now().plusSeconds(600)).build();
        return encoder.encode(JwtEncoderParameters.from(claims)).getTokenValue();
    }
}
```

Start it with `./mvnw spring-boot:run` and, from a second terminal in the project folder:

```bash
R="Authorization: Bearer $(cat reader.jwt)"; A="Authorization: Bearer $(cat admin.jwt)"
curl -s -o /dev/null -w "%{http_code}\n" localhost:8080/reports
curl -s -H "$R" localhost:8080/reports; echo
curl -s -H "$R" localhost:8080/me; echo
curl -s -o /dev/null -w "%{http_code}\n" -H "$R" -X DELETE localhost:8080/reports/7
curl -s -o /dev/null -w "%{http_code}\n" -H "$A" -X DELETE localhost:8080/reports/7
curl -s -o /dev/null -w "%{http_code}\n" -H "Authorization: Bearer $(cat reader.jwt)x" localhost:8080/reports
```

Expected output:

```text
401
["q3-revenue","q3-churn"]
asha
403
204
401
```

No token gives 401. The reader's `scope` claim became `SCOPE_reports.read`, enough for the URL rule but not for
`@PreAuthorize` on `DELETE`, so 403. The admin token passes both. One extra character breaks the signature, and
the token is rejected with 401 before any rule runs.

## Practise it

**Practice:** Write a `@WebMvcTest` for `ReportController` that imports `SecurityConfig` and uses
`jwt().authorities(new SimpleGrantedAuthority("SCOPE_reports.read"))` from `spring-security-test` to cover all
four cases without real tokens. Then add a `roles` claim to the tokens and map it to `ROLE_` authorities with a
`JwtAuthenticationConverter` bean.

## References
- [Spring Security: servlet architecture](https://docs.spring.io/spring-security/reference/servlet/architecture.html)
- [Spring Security: OAuth 2.0 resource server JWT](https://docs.spring.io/spring-security/reference/servlet/oauth2/resource-server/jwt.html)
- [Spring Security: method security](https://docs.spring.io/spring-security/reference/servlet/authorization/method-security.html)
- [Spring Security 7.0: what's new](https://docs.spring.io/spring-security/reference/7.0/whats-new.html)
