## Secure and test the service

- **Spring Security**: stateless JWT filter + `hasRole` rules (see `content-service/security`)
- **Tests**: `@WebMvcTest`, `@DataJpaTest`, Testcontainers
- **Actuator**: `/actuator/health` for Kubernetes probes, Micrometer for metrics

## What to test first

Test authorization rules with `@WebMvcTest`, so a role change cannot silently open an endpoint. Use Testcontainers for database behaviour, because an in-memory database can behave differently from PostgreSQL.