**Baseline:** Spring Boot 4.2.0 on Java 25; the worked example also runs on Java 21. Kubernetes `apps/v1`.
**Prerequisites:** "Security, testing and observability" and "Actuator: health, info, metrics, exposure and
securing the endpoints" in this topic, the memory section of "JVM internals: memory, GC and performance", and a
basic idea of Docker images and Kubernetes Deployments.

## What you will learn
- Package a Spring Boot service as a layered, cache-friendly container image, and when to let buildpacks do it.
- Choose between the JVM, the JVM with an AOT cache (Java 25) or CDS archive (Java 21), and a GraalVM native image.
- Run it on Kubernetes with the right probes, a graceful shutdown that loses no requests, and a sensible heap size.

## Three ways to build the image
| Option | How | Trade-off |
|---|---|---|
| Dockerfile with layers | `java -Djarmode=tools -jar app.jar extract --layers` | Full control; you maintain the Dockerfile |
| Cloud Native Buildpacks | `./mvnw spring-boot:build-image` | No Dockerfile; the image goes into your local Docker daemon, so Docker must be installed |
| GraalVM native image | `./mvnw -Pnative native:compile`, or `./mvnw -Pnative spring-boot:build-image` | Fast start and less memory; slow builds and closed-world limits |

**Why layers?** A Spring Boot jar is one file, so in a naive image every code change replaces the whole jar. The
`tools` jar mode (its commands are `extract`, `list-layers` and `sbom`) splits it into four layers, in this order:
`dependencies`, `spring-boot-loader`, `snapshot-dependencies` and `application`. Copy them in that order, from
least to most often changed, and a code change rebuilds and pushes only the small last layer. With
`extract --layers` the `application` layer holds a thin jar that you start with `java -jar`; the libraries sit
next to it in `lib/`. Adding `--launcher` instead extracts the exploded jar and Spring Boot's launcher, which you
start with `org.springframework.boot.loader.launch.JarLauncher`.

**Native trade-offs.** A native image is compiled ahead of time under a *closed-world* assumption. The Spring
Boot docs: "The application classpath is fixed at build time and cannot change", and "The beans defined in your
application cannot change at runtime". So `@Profile` and profile-specific configuration "have limitations", and
properties that decide whether a bean exists, such as `@ConditionalOnProperty` and `.enabled` properties, "are
not supported". Reflection needs hints, for example `@RegisterReflectionForBinding(Order.class)` for a type that
is serialised, or a `RuntimeHintsRegistrar` registered with `@ImportRuntimeHints`. To build a native image with
buildpacks you "have to build your application with at least JDK 25". Builds take minutes, so test the native
executable itself and not only the JVM build.

## A middle way: start faster on the JVM
Both options below record what the application loads during a *training run* and reuse it at the next start.
The full JVM and its JIT compiler stay, so nothing about the closed world applies. Spring Boot's
`-Dspring.context.exit=onRefresh` makes the training run stop once the application context has refreshed.
Both need the extracted form: `java -Djarmode=tools -jar app.jar extract --destination application`. The docs
warn that with the fat jar the archive "has no effect".

- **Java 25: the AOT cache** (JEP 483, added in JDK 24). Train with
  `java -XX:AOTCacheOutput=app.aot -Dspring.context.exit=onRefresh -jar app.jar` and start with
  `java -XX:AOTCache=app.aot -jar app.jar`. Spring Boot supports it "for Java 25 and above", and the cache "can be
  reused as long as the application is not updated and the same Java version is used". With buildpacks, set
  `BP_JVM_AOTCACHE_ENABLED=true` and the buildpack does the training run for you.
- **Java 21: Class Data Sharing.** Train with `-XX:ArchiveClassesAtExit=app.jsa -Dspring.context.exit=onRefresh`
  and start with `-XX:SharedArchiveFile=app.jsa`. The Spring Boot docs: "If you're using Java 25 or above, please
  use AOT cache instead of CDS."

The training run for the worked example's application on JDK 25 printed `AOTCache creation is complete: app.aot
66781184 bytes`. On one laptop, start-up to a refreshed context fell from about 3.9 s to 2.4 s with the cache.
Measure your own service; the gain depends on how many classes it loads.

## Running on Kubernetes
```mermaid
sequenceDiagram
  participant K as Kubernetes
  participant P as Pod (Spring Boot)
  K->>P: Pod marked for deletion: the grace period starts (60 s here)
  Note over K: At the same time the control plane takes the pod out of the Service's EndpointSlices
  K->>P: preStop hook: sleep 10 s while routing catches up
  K->>P: SIGTERM after the hook
  P->>P: Graceful shutdown: no new requests, wait up to 30 s for in-flight ones
  P-->>K: Process exits
  K->>P: If still running when the grace period ends: SIGKILL
```

- **Probes.** In Spring Boot 4.2 `management.endpoint.health.probes.enabled` defaults to `true`, so
  `/actuator/health/liveness` and `/actuator/health/readiness` exist without configuration. Kubernetes:
  "Liveness probes determine when to restart a container", while for a failed readiness probe "the EndpointSlice
  controller removes the Pod's IP address from the EndpointSlices of all Services that match the Pod". So
  liveness reflects only the app's own state. If it checked the database, a database outage would restart every
  pod and fix nothing. Readiness may include a dependency the pod can't serve without.
- **Startup probe.** "If a startup probe is configured, Kubernetes does not execute liveness or readiness probes
  until the startup probe succeeds." Use it for slow starts instead of a long `initialDelaySeconds` on liveness.
- **Graceful shutdown** is on by default: `server.shutdown` defaults to `graceful` for Tomcat, Jetty and Reactor
  Netty (`immediate` turns it off). On `SIGTERM` the server stops taking requests and waits up to
  `spring.lifecycle.timeout-per-shutdown-phase`, default `30s`, for active ones.
- **preStop and the grace period.** The Spring Boot docs recommend a `sleep` in a `preStop` hook "to avoid
  requests being routed to a pod that has already started shutting down"; once the hook completes, `SIGTERM` is
  sent. `terminationGracePeriodSeconds` defaults to 30 s, and the hook runs inside it: if the hook is still
  running when it expires, the kubelet grants a one-off extension of 2 s. When the grace period ends, the
  remaining processes get `SIGKILL`. So make the grace period longer than the sleep plus the shutdown phase.
- **Memory.** The heap defaults to 25% of the container's memory (`-XX:MaxRAMPercentage`, default 25). That is
  low for a container that runs one JVM, so raise it, and leave room for the JVM's non-heap memory (see "JVM
  internals: memory, GC and performance").
- **Virtual threads.** `spring.threads.virtual.enabled` (default `false`, Java 21 or later) makes Spring Boot's
  auto-configured task executor use virtual threads. In 4.2.0 it also gives Tomcat a virtual-thread executor, so
  each request runs on a virtual thread and blocking I/O no longer holds a platform thread.

## Common mistakes
- **The database in the liveness group.** An outage then restarts every pod in a loop.
- **No `preStop` sleep.** The pod stops accepting requests before every load balancer has stopped sending them,
  and clients see errors during each rollout.
- **A grace period shorter than the sleep plus the shutdown phase**, so slow requests die with `SIGKILL`.
- **An AOT cache or CDS archive used with the fat jar, a new JDK or a new build.** With the default
  `-XX:AOTMode=auto` the JVM doesn't fail: it continues without the cache, and start-up is quietly slow again.
- **Leaving the heap at 25% of the container**, then raising the memory limit when the heap is what's too small.
- **Expecting a native image to honour a profile or an `.enabled` property at run time.** Those decisions were
  made when the image was built.

## Worked example
Use the project from "Security, testing and observability". Build it and list the layers in the jar:

```bash
./mvnw -q package -DskipTests
java -Djarmode=tools -jar target/sec-0.0.1-SNAPSHOT.jar list-layers
```

Expected output (the same on Java 25 and 21):

```text
dependencies
spring-boot-loader
snapshot-dependencies
application
```

The next two files are a walkthrough: they need Docker and a cluster. A multi-stage `Dockerfile` that copies
those layers in that order, trains an AOT cache in the final image so it matches that image's JDK, and runs as
a non-root user:

```dockerfile
FROM eclipse-temurin:25-jdk AS build
WORKDIR /src
COPY . .
RUN ./mvnw -q package -DskipTests && \
    java -Djarmode=tools -jar target/sec-0.0.1-SNAPSHOT.jar extract --layers --destination /layers

FROM eclipse-temurin:25-jre
WORKDIR /app
COPY --from=build /layers/dependencies/ ./
COPY --from=build /layers/spring-boot-loader/ ./
COPY --from=build /layers/snapshot-dependencies/ ./
COPY --from=build /layers/application/ ./
RUN java -XX:AOTCacheOutput=app.aot -Dspring.context.exit=onRefresh -jar sec-0.0.1-SNAPSHOT.jar
USER 10001
EXPOSE 8080
ENTRYPOINT ["java", "-XX:AOTCache=app.aot", "-XX:MaxRAMPercentage=75", "-jar", "sec-0.0.1-SNAPSHOT.jar"]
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
      terminationGracePeriodSeconds: 60      # > 10 s preStop sleep + Spring's 30 s shutdown phase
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
              sleep:
                seconds: 10                    # let the Service stop routing first
```

The `sleep` action needs Kubernetes 1.32 or later. On older clusters use
`exec: {command: ["sh", "-c", "sleep 10"]}`, which needs a shell in the image.

To check the image's steps without Docker, run them by hand on JDK 25. Extract with `--layers`, copy the four
layer folders into one folder, then run the training command and the entry point there. Then
`curl localhost:8080/actuator/health/liveness` and `.../readiness` each return `{"status":"UP"}`, and with
`-Xlog:aot=info` the log shows `Opened AOT cache app.aot.`

**In real projects and interviews:** "how do you deploy a Spring Boot service?" is rarely about the Dockerfile.
The follow-ups are about this lesson's details: why liveness must not check the database, what happens to
in-flight requests during a rollout, how the heap is sized in a container, and when a native image is worth its
build time and its closed world.

## Practice and self-review
- Change one controller and rebuild the image. Which layers does `docker build` reuse, and which does it rebuild?
- Add the database to the liveness group. Describe what happens to every pod during a ten-minute database outage.
- With this Deployment, work out the latest point after deletion at which the container is killed. Is 60 s
  enough if a request can take 45 s?
- Train an AOT cache on Java 25 (or a CDS archive on Java 21) and compare the start-up time with and without it.
  Then rebuild the jar without retraining and start with `-Xlog:aot=info` (or `-Xlog:cds=info`). What do you see?
- List two things that work on the JVM but need extra work in a native image.

## References
- [Spring Boot: Dockerfiles and extracting the layers](https://docs.spring.io/spring-boot/reference/packaging/container-images/dockerfiles.html)
- [Spring Boot: efficient container images (the default layers)](https://docs.spring.io/spring-boot/reference/packaging/container-images/efficient-images.html)
- [Spring Boot: Cloud Native Buildpacks](https://docs.spring.io/spring-boot/reference/packaging/container-images/cloud-native-buildpacks.html)
- [Spring Boot: AOT cache and CDS](https://docs.spring.io/spring-boot/reference/packaging/aot-cache.html)
- [Spring Boot how-to: AOT cache with buildpacks](https://docs.spring.io/spring-boot/how-to/aot-cache.html)
- [Spring Boot: introducing GraalVM native images (key differences)](https://docs.spring.io/spring-boot/reference/packaging/native-image/introducing-graalvm-native-images.html)
- [Spring Boot how-to: developing your first native application](https://docs.spring.io/spring-boot/how-to/native-image/developing-your-first-application.html)
- [Spring Framework: ahead-of-time optimizations and runtime hints](https://docs.spring.io/spring-framework/reference/core/aot.html)
- [Spring Boot: graceful shutdown](https://docs.spring.io/spring-boot/reference/web/graceful-shutdown.html)
- [Spring Boot: deploying to Kubernetes (probes, preStop)](https://docs.spring.io/spring-boot/how-to/deployment/cloud.html)
- [Spring Boot: task execution and virtual threads](https://docs.spring.io/spring-boot/reference/features/task-execution-and-scheduling.html)
- [The java command, JDK 25 (AOT cache, CDS, MaxRAMPercentage)](https://docs.oracle.com/en/java/javase/25/docs/specs/man/java.html)
- [Kubernetes: pod lifecycle (container probes)](https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/)
- [Kubernetes: pod termination (grace period, preStop, SIGKILL)](https://kubernetes.io/docs/concepts/workloads/pods/pod-termination/)
- [Kubernetes: configure liveness, readiness and startup probes](https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/)
