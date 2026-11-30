## Container security

Containers are only as safe as their images and runtime flags.

**Build time**

- Use small, trusted base images (`-alpine`, `distroless`, Chainguard)
- Pin versions or digests: `FROM node:20.17-alpine@sha256:...`
- Never bake secrets into layers; use BuildKit secrets: `RUN --mount=type=secret,id=npm npm ci`
- Add a `.dockerignore` (node_modules, .git, .env)
- Scan: `trivy image myapp:1.0` or `docker scout cves myapp:1.0`
- Generate an SBOM and sign images (`cosign sign`)

## Run time

**Run time**

```dockerfile
RUN addgroup -S app && adduser -S app -G app
USER app
HEALTHCHECK CMD wget -qO- http://localhost:3000/health || exit 1
```

```bash
docker run --read-only --cap-drop ALL --security-opt no-new-privileges \
  --memory 256m --cpus 0.5 myapp:1.0
```

**Operations:** log to stdout/stderr, handle `SIGTERM` for graceful shutdown, keep one process per container, and tag images immutably (git SHA) rather than reusing `latest`.