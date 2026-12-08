# Single all-in-one image: React frontend + Spring Boot (content, Core) + NestJS + Go behind nginx.
# The default (last) stage has no database and expects an external PostgreSQL (EMBEDDED_DB=false + DB_HOST).
# For a self-contained local demo with an embedded PostgreSQL: docker build --target demo -t sarvaikam-demo .
# Build from the repo root:  docker build -t sarvaikam .   (Kaniko: default --dockerfile=Dockerfile, --context=repo root)

# ---------- content-service (Java / Spring Boot) ----------
FROM maven:3.9-eclipse-temurin-21 AS content
# Maven Central answers shared CI runners with 429 Too Many Requests, sometimes for longer than any retry waits.
# Fetch from Google's mirror of Maven Central (docker/maven-settings.xml), and retry 6 times from 10 s apart
# instead of Maven Resolver 1.x's default 3 times, 5 s apart (Retry-After is still obeyed).
ENV MAVEN_OPTS="-Daether.connector.http.retryHandler.count=6 -Daether.connector.http.retryHandler.interval=10000"
COPY docker/maven-settings.xml /root/.m2/settings.xml
WORKDIR /src
COPY services/content-service/pom.xml .
RUN mvn -q -B dependency:go-offline
COPY services/content-service/src ./src
RUN mvn -q -B -DskipTests package

# ---------- Sarvaikam Core (Java / Spring Modulith) ----------
FROM maven:3.9-eclipse-temurin-21 AS core
ENV MAVEN_OPTS="-Daether.connector.http.retryHandler.count=6 -Daether.connector.http.retryHandler.interval=10000"
COPY docker/maven-settings.xml /root/.m2/settings.xml
WORKDIR /src
COPY services/core/pom.xml .
RUN mvn -q -B dependency:go-offline
COPY services/core/src ./src
RUN mvn -q -B -DskipTests package

# ---------- auth-service (NestJS / TypeScript) ----------
FROM node:24-alpine3.24 AS auth
WORKDIR /src
COPY services/auth-service/package*.json ./
RUN npm ci --no-audit --no-fund
COPY services/auth-service/tsconfig.json ./
COPY services/auth-service/src ./src
RUN npm run build

# Fresh production-only install: "npm prune" can leave build tools behind (e.g. TypeScript 7's native tsc binary).
FROM node:24-alpine3.24 AS auth-deps
WORKDIR /src
COPY services/auth-service/package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund

# ---------- progress-service (Go) ----------
FROM golang:1.27.3-alpine3.24 AS progress
WORKDIR /src
COPY services/progress-service/go.mod services/progress-service/go.sum ./
RUN go mod download
COPY services/progress-service/*.go ./
RUN CGO_ENABLED=0 go build -ldflags="-s -w" -o /out/progress-service .

# ---------- web app (React / Vite, at the repo root) ----------
FROM node:24-alpine3.24 AS web
WORKDIR /src
COPY package*.json ./
RUN npm ci --no-audit --no-fund
COPY index.html vite.config.ts tsconfig.json postcss.config.js tailwind.config.js tokens.preset.js design-tokens.json .env.development ./
COPY scripts ./scripts
COPY public ./public
COPY src ./src
# The app bundles the list of moved lesson addresses (src/App.tsx).
COPY content/redirects.json ./content/redirects.json
RUN npm run build

# ---------- runtime (shared by demo and the default image) ----------
FROM alpine:3.24 AS runtime
# Everything runs as uid/gid 10001 so the image works under runAsNonRoot + drop ALL capabilities.
# Minimum versions are the Trivy-gate fixes; bump them when the scan flags a new fixed release.
# Changing this line also invalidates Kaniko's cached layer so apk fetches current packages.
RUN apk upgrade --no-cache \
    && apk add --no-cache openjdk21-jre-headless "nodejs>=24.22.3-r0" nginx supervisor \
       "postgresql17>=17.12-r0" postgresql17-contrib "libpq>=18.7-r0" tzdata \
    && addgroup -g 10001 -S app && adduser -u 10001 -G app -S -D -H app \
    && mkdir -p /data /tmp/runtime \
    && chown -R 10001:10001 /data /tmp/runtime \
    && chmod 0775 /data

COPY --from=content  /src/target/content-service-1.0.0.jar /app/content/app.jar
COPY --from=core     /src/target/core-1.0.0.jar /app/core/app.jar
COPY --from=auth-deps /src/node_modules /app/auth/node_modules
COPY --from=auth     /src/dist /app/auth/dist
COPY --from=auth     /src/package.json /app/auth/package.json
# Applied by auth-service at startup (dist/migrate.js).
COPY services/auth-service/migrations /app/auth/migrations
COPY --from=progress /out/progress-service /app/progress/progress-service
COPY --from=web      /src/dist /usr/share/nginx/html

COPY docker/nginx.conf.template docker/proxy_headers docker/supervisord.conf /etc/sarvaikam/
COPY docker/entrypoint.sh /entrypoint.sh
# Guard against CRLF line endings from Windows checkouts.
RUN sed -i 's/\r$//' /entrypoint.sh /etc/sarvaikam/* && chmod 0755 /entrypoint.sh

# Only non-secret defaults live in the image. Environment-specific defaults and validation
# (dev / staging / prod) are applied by /entrypoint.sh from APP_ENV.
ENV APP_ENV=dev \
    PORT=8080 \
    POSTGRES_DB=sarvaikam \
    POSTGRES_USER=sarvaikam

USER 10001:10001
EXPOSE 8080
VOLUME /data
HEALTHCHECK --interval=30s --timeout=5s --start-period=120s CMD wget -qO- http://127.0.0.1:${PORT}/ready || exit 1
ENTRYPOINT ["/entrypoint.sh"]

# ---------- demo: adds an embedded PostgreSQL for one-container local runs ----------
FROM runtime AS demo
USER root
RUN apk add --no-cache "postgresql17>=17.12-r0" postgresql17-contrib "libpq>=18.7-r0"
USER 10001:10001

# ---------- default image (Kaniko/CI build this): no database server inside ----------
FROM runtime AS app
