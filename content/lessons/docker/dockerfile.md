**Baseline:** Docker Engine 29 with BuildKit, `node:24-alpine`. **Prerequisites:** Containers vs VMs, and basic Node.js and npm. Docker installed.

## What you will learn
What the common Dockerfile instructions do, and how to order them so rebuilds take seconds, not minutes.

## What each instruction does
A Dockerfile is a recipe for an image, run top to bottom:

- `FROM` picks the base image.
- `WORKDIR` sets, and creates, the working directory.
- `COPY` copies files from the **build context**, the folder you pass to `docker build`.
- `RUN` runs a command at build time and saves the result.
- `ENV` sets an environment variable for later steps and the running container.
- `EXPOSE` only documents the port; `-p` on `docker run` publishes it.
- `USER` switches away from root. Official Node images include a `node` user.
- `CMD` is the default command. Use the JSON (exec) form, `["node", "server.js"]`, so your app is PID 1 and receives `SIGTERM` on stop. The shell form wraps it in `/bin/sh`, which may not pass the signal on.

## Layer order and the build cache
`RUN`, `COPY` and `ADD` each create a layer. On a rebuild, Docker reuses a cached layer if the instruction and its input files are unchanged. As soon as one layer changes, every layer after it is rebuilt.

So copy `package.json` and `package-lock.json` and install dependencies before copying your source. Source changes all day, dependencies rarely, so most rebuilds skip `npm ci`. Put what changes least at the top.

A `.dockerignore` file keeps `node_modules`, `.git` and `.env` out of the build context. Builds get faster, a local `node_modules` cannot overwrite the image's, and secrets stay out of layers. Multi-stage builds, the next lesson, shrink images further.

## Worked example
`server.js`:

```javascript
const http = require("http");
const port = process.env.PORT || 3000;
http.createServer((req, res) => res.end("hello from a container\n"))
  .listen(port, () => console.log(`listening on ${port}`));
process.on("SIGTERM", () => process.exit(0));
```

Run `npm init -y`, then `npm install` to create `package-lock.json`. Add a `.dockerignore` listing `node_modules`, `.git` and `.env`. Then the `Dockerfile`:

```dockerfile
FROM node:24-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
ENV PORT=3000
EXPOSE 3000
USER node
CMD ["node", "server.js"]
```

```bash
docker build -t myapp:1.0 .
docker run --rm -d --name myapp -p 3000:3000 myapp:1.0
curl http://localhost:3000
docker stop myapp
```

`curl` prints `hello from a container`. `docker stop` returns quickly because the app handles `SIGTERM`. Now change the message and build again. The `RUN npm ci` step is marked `CACHED`; only the steps from `COPY . .` onward run.

## Practice and self-review
1. Move `COPY . .` above `RUN npm ci`, change `server.js`, and rebuild. What happens to the install step?
2. Change `CMD` to the shell form and time `docker stop`. Explain any difference.
3. Run `docker history myapp:1.0` and match each layer to a Dockerfile line.

## References
- [Dockerfile reference](https://docs.docker.com/reference/dockerfile/)
- [Docker build cache](https://docs.docker.com/build/cache/)
