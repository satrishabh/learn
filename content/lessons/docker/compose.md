**Baseline:** Docker Engine 29 with Docker Compose v5, `postgres:16`, `adminer`. **Prerequisites:** Writing a Dockerfile, and running single containers with `docker run`.

## What you will learn
How to describe several containers, their network, volumes and start order in one file, and run the whole stack with one command.

## What Compose gives you
A real app is rarely one container. An API, a database and a cache each need ports, environment variables and volumes, and typing those as `docker run` flags is error-prone. Compose puts it all in `compose.yaml` (`docker-compose.yml` also works), and `docker compose up` starts everything.

Compose also:

- creates a network for the project, where each service reaches the others by its service name, such as `db`;
- creates named volumes that survive `docker compose down`;
- prefixes containers, networks and volumes with the project name, by default the folder name.

Use `docker compose`, the Compose plugin (v2 or later; the current release is v5), not the retired `docker-compose` v1. The top-level `version:` key is obsolete.

## Start order is not readiness
`depends_on` starts the database container first, but a started container is not a ready database. Postgres needs a few seconds to accept connections, so an API that connects at startup crashes. Add a `healthcheck` to the database and use `condition: service_healthy`, so the dependent service waits until the check passes.

Keep passwords out of the file. Compose reads a `.env` file in the project folder and substitutes `${VARIABLE}` values. Do not commit `.env`.

Compose runs on one host, which suits local development and CI. For many hosts and self-healing, use an orchestrator such as Kubernetes. This project's root `docker-compose.yml` uses Compose to run Postgres, the backend services and the frontend together on your machine.

## Worked example
Save as `compose.yaml`. Adminer, a small database web UI, stands in for your API; in your own project you would write `build: .` instead of `image:`.

```yaml
services:
  db:
    image: postgres:16
    environment:
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:-devpass}
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres"]
      interval: 5s
      timeout: 3s
      retries: 10
  admin:
    image: adminer
    depends_on:
      db:
        condition: service_healthy
    ports:
      - "8080:8080"
volumes:
  pgdata:
```

```bash
docker compose up -d
docker compose ps
docker compose exec db psql -U postgres -c "select version();"
docker compose down
```

`docker compose ps` shows `db` as `healthy`, and `admin` starts only after that. Open `http://localhost:8080` and log in with server `db`, user `postgres` and password `devpass`. The server name works because both services share the project network. `docker compose down` removes the containers and network but keeps `pgdata`. Add `-v` to delete the volume too.

## Practice and self-review
1. Remove the `healthcheck` and the condition. What does `depends_on` still guarantee?
2. Create a table, run `docker compose down`, then `up -d`. Is the table still there? Repeat with `down -v`.
3. Set `POSTGRES_PASSWORD` in a `.env` file and confirm the new password is used on a fresh volume. Why does it not change an existing one?

## References
- [Docker Compose documentation](https://docs.docker.com/compose/)
- [Compose file reference](https://docs.docker.com/reference/compose-file/)
