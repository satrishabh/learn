**Baseline:** Spring Boot 4.2.0, Java 21 (Java 25 for the AOT cache), Kubernetes `apps/v1`.
**Prerequisites:** *Security, testing and observability*, the JVM memory section of *JVM internals*, and a
basic idea of Docker images and Kubernetes Deployments.

## What you will learn
You will package a Spring Boot service as a small, cache-friendly container image, choose between the JVM and a
GraalVM native image, and run it on Kubernetes with probes and a clean shutdown.

## Three ways to build the image
| Option | How | Trade-off |
|---|---|---|
| Dockerfile with layers | `java -Djarmode=tools -jar app.jar extract --layers --launcher` | Full control; you maintain the Dockerfile |
| Cloud Native Buildpacks | `./mvnw spring-boot:build-image` | No Dockerfile; needs a Docker-compatible daemon |
| GraalVM native image | `./mvnw -Pnative native:compile`, or `-Pnative spring-boot:build-image` | Starts in a fraction of a second with less memory; slow builds and closed-world limits |

**Why layers?** A fat jar is one file, so changing one line of your code changes the whole image layer. The
`tools` jar mode splits it into `dependencies`, `spring-boot-loader`, `snapshot-dependencies` and
`application`, from least to most often changed. Copy them in that order, and a code change rebuilds and
pushes only the small last layer.

**Native trade-offs.** A native image is compiled ahead of time under a *closed-world* assumption: the classpath
and the beans are fixed at build time. Profiles and `@ConditionalOnProperty` choices can't change at run time,
reflection needs hints (`@RegisterReflectionForBinding`, `RuntimeHintsRegistrar`), and builds take minutes.
Run your tests as native too (`-PnativeTest`) before you trust it.

**A middle way on the JVM.** Class Data Sharing archives the parsed classes from a training run. On Java 21,
run the extracted jar once with `-XX:ArchiveClassesAtExit=app.jsa -Dspring.context.exit=onRefresh`, then start
with `-XX:SharedArchiveFile=app.jsa`. On Java 25, the AOT cache does more of the same work: train with
`-XX:AOTCacheOutput=app.aot` and start with `-XX:AOTCache=app.aot`. Both keep the full JVM and its JIT.

## Running on Kubernetes
- **Probes.** Spring Boot 4 enables the liveness and readiness health groups by default:
  `/actuator/health/liveness` and `/actuator/health/readiness`. Liveness should reflect only the app's own
  state. If it checked the database, a database outage would restart every pod and make things worse.
  Readiness may include dependencies, because failing it only stops traffic to that pod.
- **Startup probe.** Give slow starts their own probe, so the liveness probe doesn't kill a pod that is
  still starting.
- **Graceful shutdown** is the default (`server.shutdown=graceful`). On `SIGTERM`, Spring stops taking new
  requests and waits up to `spring.lifecycle.timeout-per-shutdown-phase` (30 s) for in-flight ones. A short
  `preStop` sleep gives Kubernetes time to remove the pod from the Service first. Keep
  `terminationGracePeriodSeconds` longer than the sleep plus that timeout.
- **Memory.** Set the container's memory limit, then `-XX:MaxRAMPercentage` (often 75) so heap plus
  non-heap memory fits inside it.
- **Virtual threads.** `spring.threads.virtual.enabled=true` on Java 21 or later serves each request on a
  virtual thread, so blocking I/O no longer ties up a platform thread.

## Worked example
Use the project from *Security, testing and observability*. Build it and list the layers in the jar:

```bash
./mvnw -q package -DskipTests
java -Djarmode=tools -jar target/sec-0.0.1-SNAPSHOT.jar list-layers
```

Expected output:

```text
dependencies
spring-boot-loader
snapshot-dependencies
application
```

The next two files are a walkthrough: they need Docker and a cluster. A multi-stage `Dockerfile` that copies
those layers in that order and runs as a non-root user:

```dockerfile
FROM eclipse-temurin:21-jdk AS build
WORKDIR /src
COPY . .
RUN ./mvnw -q package -DskipTests && \
    java -Djarmode=tools -jar target/*.jar extract --layers --launcher --destination /layers

FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=build /layers/dependencies/ ./
COPY --from=build /layers/spring-boot-loader/ ./
COPY --from=build /layers/snapshot-dependencies/ ./
COPY --from=build /layers/application/ ./
USER 10001
EXPOSE 8080
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "org.springframework.boot.loader.launch.JarLauncher"]
```

A Deployment that wires up the probes and the shutdown sequence:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: content-service
spec:
  replicas: 2
  selector:
    matchLabels:
      app: content-service
  template:
    metadata:
      labels:
        app: content-service
    spec:
      terminationGracePeriodSeconds: 60      # > preStop sleep + Spring's 30 s shutdown phase
      containers:
        - name: app
          image: ghcr.io/sarvaikam/content-service:1.4.0
          ports:
            - containerPort: 8080
          env:
            - name: SPRING_THREADS_VIRTUAL_ENABLED
              value: "true"
          resources:
            requests:
              cpu: 500m
              memory: 768Mi
            limits:
              memory: 768Mi
          startupProbe:
            httpGet:
              path: /actuator/health/liveness
              port: 8080
            periodSeconds: 2
            failureThreshold: 60               # up to 2 minutes to start
          livenessProbe:
            httpGet:
              path: /actuator/health/liveness
              port: 8080
            periodSeconds: 10
          readinessProbe:
            httpGet:
              path: /actuator/health/readiness
              port: 8080
            periodSeconds: 5
          lifecycle:
            preStop:
              exec:
                command: ["sh", "-c", "sleep 10"]  # let the Service stop routing first
```

To check the image's entry point without Docker, extract the layers, copy all four into one folder, and run
`java org.springframework.boot.loader.launch.JarLauncher` there. Then `curl localhost:8080/actuator/health/liveness`
and `.../readiness` each return `{"status":"UP"}`.

## Practice and self-review
- Change one controller and rebuild the image. Which layers does `docker build` reuse, and which does it rebuild?
- Add the database to the liveness group. Describe what happens to every pod during a ten-minute database outage.
- Work out the worst-case time from `SIGTERM` to a killed container with this Deployment. Is 60 s enough?
- Train a CDS archive on Java 21 and compare the "Started ... in" time with and without it.
- List two things that work on the JVM but need extra work in a native image.

## References
- [Spring Boot: efficient container images and Dockerfiles](https://docs.spring.io/spring-boot/reference/packaging/container-images/dockerfiles.html)
- [Spring Boot: GraalVM native images](https://docs.spring.io/spring-boot/reference/packaging/native-image/index.html)
- [Spring Boot: deploying to Kubernetes](https://docs.spring.io/spring-boot/how-to/deployment/cloud.html)
- [Kubernetes: liveness, readiness and startup probes](https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/)
