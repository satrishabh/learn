**Baseline:** Docker Engine 29 with BuildKit (the default builder since Engine 23.0), Go 1.27, `gcr.io/distroless/static-debian13`. **Prerequisites:** Writing a Dockerfile (instructions, layers and the build cache).

## What you will learn
You will split a Dockerfile into a build stage and a runtime stage, so the image you ship holds your program and nothing else. You will choose a runtime base image, avoid the static-linking trap that makes Go binaries fail in tiny images, and use build targets and stage order to keep builds fast.

## Why the build tools should not ship
To compile a Go service you need the Go toolchain, the module cache and the source. To run it you need one binary. A single-stage Dockerfile ships all of it, and that costs you three ways:

- **Size.** Every node and every CI runner pulls the whole image, so deploys and scale-ups are slower.
- **Attack surface.** A compiler, a shell and a package manager in production are tools for an attacker.
- **Scanner noise.** Vulnerability scanners report CVEs in every package in the image, including ones your program never uses.

A **multi-stage build** has several `FROM` lines. Each starts a new stage, and `AS build` names it. Only the **last** stage becomes the image. `COPY --from=build /out/hello /hello` copies one file out of an earlier stage, and everything else in that stage is left behind. `--from` also accepts an image name, such as `COPY --from=nginx:1.29 /etc/nginx/nginx.conf /tmp/`.

## Choosing the runtime base image
| Base | What it contains | Good for |
|---|---|---|
| `scratch` | Nothing at all: no CA certificates, no time zone data, no users | Fully static binaries that make no TLS calls |
| `gcr.io/distroless/static-debian13` | CA certificates, time zone data, `/etc/passwd` with a `nonroot` user; no shell or package manager | Static Go or Rust binaries |
| `alpine` | musl libc, BusyBox shell, `apk` | When you need a shell or a few packages |
| `-slim` Debian variants, such as `node:24-slim` | glibc and a minimal Debian | Runtimes and native libraries built for glibc |

The distroless project says its smallest image, `static-debian13`, is around 2 MiB. Its `:nonroot` tag runs as user `nonroot` (UID 65532), so you do not need your own `USER` line.

**The static-linking trap.** A Go binary built with cgo enabled links against the C library dynamically. Copied into `scratch` or `distroless/static`, it fails at start with a confusing `no such file or directory`: the binary is there, but its dynamic loader is not. Build with `CGO_ENABLED=0` for these images. The Alpine-based Go image has no C compiler, and since Go 1.20 the toolchain then turns cgo off by itself, so builds there happen to be static. The Debian-based `golang:1.27` image has a C compiler, so cgo stays on and the binary can depend on the C library. Set the variable explicitly and you do not depend on which image you build in.

**The no-shell trap.** Without a shell you cannot `docker exec ... sh` into the container. Debug with the distroless `:debug` tags, which add a BusyBox shell, or attach a debugging container, rather than adding a shell to the production image.

## Stages, targets and the cache
BuildKit builds only the stages the final stage depends on, and runs independent stages in parallel. Two uses follow:

- **`--target`** stops at a named stage: `docker build --target build -t hello:build .` gives you the toolchain image, for example to run tests in CI. A `test` stage that runs `go test ./...` is a common pattern.
- **Cache order still matters inside each stage.** Copy `go.mod` and `go.sum` and run `go mod download` before copying the source, so a code change does not download every dependency again. Add a `.dockerignore`, as in the previous lesson, so local binaries and `.git` stay out of the build context.

Interpreted languages use the same idea. A TypeScript service compiles in one stage, and the final stage installs only production dependencies and copies the compiled output:

```dockerfile
FROM node:24-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist ./dist
USER node
CMD ["node", "dist/main.js"]
```

This project's `auth-service` and `progress-service` images are built this way.

## Worked example
This machine has no Docker engine, so this is a walkthrough. The Go program was compiled and run, and the Dockerfile passes `hadolint` with no findings. A small health endpoint, like the one in `progress-service`. Save as `main.go`:

```go
package main

import (
	"fmt"
	"log"
	"net/http"
	"os"
)

func main() {
	port := os.Getenv("PORT")
	if port == "" {
		port = "8083"
	}
	http.HandleFunc("/healthz", func(w http.ResponseWriter, r *http.Request) {
		fmt.Fprintln(w, "ok")
	})
	log.Printf("listening on :%s", port)
	log.Fatal(http.ListenAndServe(":"+port, nil))
}
```

Create `go.mod` with two lines, `module example.com/hello` and `go 1.27`. A real service with dependencies also copies `go.sum`. Then the `Dockerfile`:

```dockerfile
# syntax=docker/dockerfile:1

# Stage 1: compile with the full Go toolchain.
FROM golang:1.27-alpine AS build
WORKDIR /src
COPY go.mod ./
RUN go mod download
COPY *.go ./
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/hello .

# Stage 2: ship only the binary.
FROM gcr.io/distroless/static-debian13:nonroot
COPY --from=build /out/hello /hello
EXPOSE 8083
ENTRYPOINT ["/hello"]
```

Build, run and compare:

```bash
docker build -t hello:1.0 .
docker build --target build -t hello:build .
docker image ls hello
docker run --rm -d --name hello -p 8083:8083 hello:1.0
curl http://localhost:8083/healthz
docker run --rm --entrypoint sh hello:1.0
docker stop hello
```

What to look for:

- `curl` prints `ok`, and `docker logs hello` shows `listening on :8083`.
- `docker image ls` lists both tags. Compare their sizes: the `build` tag carries the whole Go toolchain, and `1.0` carries one binary on a tiny base.
- The `--entrypoint sh` run fails, because the image has no shell. That is the point.
- `-ldflags="-s -w"` strips debug symbols to shrink the binary, and `-trimpath` removes your local file paths from it.

## Practice and self-review
1. Remove `CGO_ENABLED=0`, rebuild and run. Does it still work on `golang:1.27-alpine`? What would change on the Debian-based `golang:1.27` image?
2. Change the final stage to `FROM scratch` and call an `https://` URL from the program. What is missing, and how would you add it?
3. Add a `test` stage that runs `go test ./...`, and build it with `--target test`. Does a normal `docker build` run your tests?
4. Edit `main.go` and rebuild. Which steps show `CACHED`, and why?
5. Write a one-paragraph case for using distroless rather than Alpine for this service, and one case against it.

## References
- [Multi-stage builds](https://docs.docker.com/build/building/multi-stage/)
- [Dockerfile reference](https://docs.docker.com/reference/dockerfile/)
- [Distroless container images](https://github.com/GoogleContainerTools/distroless)
- [Golang official image](https://hub.docker.com/_/golang)
