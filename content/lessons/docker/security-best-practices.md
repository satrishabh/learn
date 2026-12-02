**Baseline:** Docker Engine 29 with BuildKit, `node:24-alpine`. **Prerequisites:** Writing a Dockerfile, Multi-stage builds and small images, and Networking and volumes. The `server.js` app from the Dockerfile lesson.

## What you will learn
You will harden an image and the container that runs it, layer by layer. You will keep secrets out of image layers, run as a non-root user, drop privileges the app does not need, and add scanning, an SBOM and signing to your pipeline. Each control is there to limit what an attacker can do once they find a bug in your app.

## Build time: what goes into the image
**Start small and trusted.** Every package in the base image is code you ship and must patch. Use Docker Official Images or another trusted publisher, and the smallest base that works: `-alpine`, `-slim`, distroless or Chainguard images.

**Pin what you build on.** A tag such as `node:24-alpine` moves when the image is rebuilt. That brings security fixes, but also changes you did not review. For reproducible builds, pin the digest as well: `FROM node:24-alpine@sha256:<digest>`. `docker buildx imagetools inspect node:24-alpine` prints the current digest. Let a bot such as Renovate or Dependabot propose digest updates, so pinning does not mean never patching.

**Never put secrets in layers.** Anything in `ENV`, a build `ARG` or a copied file stays in the image, and anyone who can pull it can read it with `docker history` or by unpacking the layers. Deleting the file in a later `RUN` does not help: the earlier layer still holds it. Use a **BuildKit secret mount** instead:

```dockerfile
RUN --mount=type=secret,id=npmrc,target=/root/.npmrc npm ci --omit=dev
```

`docker build --secret id=npmrc,src=$HOME/.npmrc .` mounts the file for that one step only. `target` matters: without it the secret appears at `/run/secrets/npmrc`, where npm never looks. The mount is optional by default, so a build with no `--secret` flag still works for public packages.

**Keep the build context clean.** A `.dockerignore` that lists `.env`, `.git` and `node_modules` stops `COPY . .` from shipping them.

## Run time: what the container may do
**Run as a non-root user**, and prefer a numeric ID: `USER 1000:1000`. Kubernetes' `runAsNonRoot` check can only verify a numeric user. If the image names one, such as `USER node`, and the pod does not set `runAsUser`, the kubelet refuses to start the container. Leave application files owned by root, so a compromised process cannot rewrite its own code.

**Drop what the app does not use.** A container runs with a default set of Linux capabilities, and most apps need none of them:

| Flag | Effect |
|---|---|
| `--read-only` | Root filesystem is read-only; pair it with `--tmpfs /tmp` for scratch files |
| `--cap-drop ALL` | Removes all Linux capabilities; add back only what you need, for example `--cap-add NET_BIND_SERVICE` |
| `--security-opt no-new-privileges` | Stops set-user-ID programs from gaining privileges |
| `--memory 256m --cpus 0.5 --pids-limit 100` | One container cannot starve the host, or fork-bomb it |

Never use `--privileged` for an application, and never mount `/var/run/docker.sock` into a container: either gives root on the host to anyone who controls the container. Rootless Docker goes further, and runs the daemon itself without root.

## Supply chain and operations
- **Scan** images in CI and fail on fixable critical findings: `trivy image myapp:1.0` or `docker scout cves myapp:1.0`. Rescan running images regularly, because new CVEs appear after you build.
- **Record what is inside.** `docker buildx build --sbom=true --provenance=mode=max` attaches a software bill of materials and build provenance to the image when it is pushed.
- **Sign** pushed images with `cosign sign`, and verify signatures before deploying.
- **Tag immutably** with the Git commit SHA, and deploy by tag or digest, never `latest`.
- **Operate cleanly:** log to stdout and stderr, handle `SIGTERM`, run one main process per container. `HEALTHCHECK` is used by Docker and Compose; Kubernetes ignores it and uses probes instead.

## Worked example
This machine has no Docker engine, so this is a walkthrough with no recorded output. The Dockerfile passes `hadolint` with no findings. It hardens the Node app from the Dockerfile lesson. Save as `Dockerfile` next to `server.js` and `package.json`:

```dockerfile
# syntax=docker/dockerfile:1
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production

# The token is mounted for this one step only; it never lands in a layer.
COPY package*.json ./
RUN --mount=type=secret,id=npmrc,target=/root/.npmrc npm ci --omit=dev

# App files stay owned by root, so the app user can read them but not change them.
COPY server.js ./

# UID 1000 is the "node" user in the official image. A numeric user lets
# Kubernetes verify runAsNonRoot.
USER 1000:1000
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s \
  CMD ["/bin/sh", "-c", "wget -q -O /dev/null http://127.0.0.1:3000/ || exit 1"]
CMD ["node", "server.js"]
```

Build it, then run it with the hardening flags:

```bash
docker build -t myapp:1.0 .
docker run -d --name myapp -p 127.0.0.1:3000:3000 \
  --read-only --tmpfs /tmp \
  --cap-drop ALL --security-opt no-new-privileges \
  --memory 256m --cpus 0.5 --pids-limit 100 \
  myapp:1.0
curl http://localhost:3000
docker exec myapp id
docker exec myapp touch /app/hacked
docker inspect --format '{{.State.Health.Status}}' myapp
docker history myapp:1.0
```

What to look for:

- `curl` prints `hello from a container`, so the app works with every restriction in place.
- `id` reports `uid=1000(node)`, not root.
- `touch /app/hacked` fails: the root filesystem is read-only, and the user does not own `/app` anyway.
- After the first 30-second interval, the health status changes from `starting` to `healthy`.
- `docker history` lists the `RUN` step, but no token. Only `--secret` would supply it, and it is never stored.

Then scan it with `trivy image myapp:1.0`, and read which findings come from the base image and which from your dependencies.

## Practice and self-review
1. Replace the secret mount with `ARG NPM_TOKEN` and build with `--build-arg`. Use `docker history` to find the token. Why does `--no-cache` not help?
2. Change `USER 1000:1000` to `USER node`. What would Kubernetes do with `runAsNonRoot: true`, and why?
3. Remove `--tmpfs /tmp` and run an app that writes temporary files. What fails, and what does that tell you about the app?
4. List three ways an attacker with code execution in this container is limited by the flags above.
5. Your scanner reports a critical CVE in a package your app never calls. Do you ship? Write down the factors.

## References
- [Docker build secrets](https://docs.docker.com/build/building/secrets/)
- [Docker Engine security](https://docs.docker.com/engine/security/)
- [Running containers: runtime privilege and capabilities](https://docs.docker.com/engine/containers/run/)
- [Build attestations](https://docs.docker.com/build/metadata/attestations/)
