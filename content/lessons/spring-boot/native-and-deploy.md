## Native images and deployment

- Build OCI images without a Dockerfile: `./mvnw spring-boot:build-image`
- **GraalVM native image** starts in milliseconds with low memory: `./mvnw -Pnative native:compile`
- **Virtual threads**: `spring.threads.virtual.enabled=true` (Boot 3.2+ on Java 21)
- **Graceful shutdown**: `server.shutdown=graceful`
- **Probes**: `management.endpoint.health.probes.enabled=true` exposes `/actuator/health/liveness` and `/readiness`
- **Metrics**: Micrometer + Prometheus registry, tracing with OpenTelemetry

## Health probes

Spring Boot apps on Kubernetes usually define startup, readiness and liveness probes so traffic only reaches healthy pods.