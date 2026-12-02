**Baseline:** Docker Engine 29 on Linux (Docker Desktop behaves the same unless noted), `postgres:16`. **Prerequisites:** Writing a Dockerfile, and Docker Compose for multi-service apps.

## What you will learn
You will learn how containers find each other on a network, what publishing a port really exposes, and where container data lives. You will choose between named volumes, bind mounts and tmpfs, and avoid the mount mistakes that silently lose database data.

## Networks and name resolution
Every container gets its own network namespace: its own interfaces, IP address and ports. Docker connects it to a network through a **driver**:

| Driver | What it does | Use |
|---|---|---|
| `bridge` | A private virtual network on one host; the default | Most single-host setups |
| `host` | No isolation; the container uses the host's network stack | Linux hosts, when you need raw network performance |
| `overlay` | One network spread across several Docker hosts | Docker Swarm |
| `macvlan` | Gives the container its own MAC address on your LAN | Legacy apps that expect a physical device |
| `none` | Only a loopback interface | Batch jobs that need no network |

The trap is the **default bridge**. Containers started without `--network` join it, and there they can reach each other only by IP address. A **user-defined bridge**, made with `docker network create`, adds an embedded DNS server, so containers find each other by **container name** or by a `--network-alias`. Compose creates a user-defined network for every project, which is why `db` worked as a host name in the Compose lesson.

User-defined networks also isolate: containers on different networks cannot reach each other. A container can join several networks with `docker network connect`. Put a database on a `backend` network that only the API also joins, and keep the public proxy on a `frontend` network.

## Publishing ports
Containers on the same network talk on their internal ports with no `-p` at all. Publish a port only for traffic from **outside** Docker:

- `-p 8080:80` listens on port 8080 on **every** host interface. Anyone who can reach the host can reach the container.
- `-p 127.0.0.1:8080:80` listens only on the host's loopback interface. Use this for databases and admin tools on a laptop or a shared server.
- `EXPOSE` in a Dockerfile only documents a port. It publishes nothing.

On Linux, Docker writes its own packet filter rules for published ports, and they take effect before the rules of host firewalls such as `ufw`. A port your firewall "blocks" can still be open. Do not publish what you do not mean to expose.

## Where data lives: volumes, bind mounts and tmpfs
A container's writable layer disappears with `docker rm`. It is also slower than a volume for heavy writes. Keep data that matters outside it:

| Type | Example | Lives in | Good for |
|---|---|---|---|
| Named volume | `--mount type=volume,src=pgdata,dst=/var/lib/postgresql/data` | Docker's storage area, managed by Docker | Databases and any data that must outlive containers |
| Bind mount | `--mount type=bind,src="$(pwd)"/src,dst=/app/src,readonly` | A folder you choose on the host | Source code for live reload in development; config files |
| tmpfs | `--mount type=tmpfs,dst=/tmp` | Host memory; gone when the container stops | Scratch files you do not want written to the container's layer or a volume |

Traps worth knowing:

- **A wrong mount path persists nothing.** For `postgres:17` and below, mount at `/var/lib/postgresql/data`. From `postgres:18`, the image's data directory changed to `/var/lib/postgresql/18/docker`, and the volume belongs at `/var/lib/postgresql`. Read the image's documentation for the path; never guess.
- **Images can declare a `VOLUME`.** If you do not mount one, Docker creates an anonymous volume with a random name. Your data then sits somewhere you will not find on the next `docker run`.
- **An empty named volume is filled from the image** the first time it is mounted. A bind mount is not: it hides whatever the image had at that path.
- **`-v` creates missing host paths**, as empty directories owned by root. `--mount` fails instead, which catches typos. Prefer `--mount` in scripts.
- **File ownership** inside a bind mount follows host user IDs. A container running as UID 1000 cannot write to a host folder owned by another user.
- **Back up databases with their own tools**, such as `pg_dump`. Copying the files of a running database can capture them half-written.

## Worked example
This machine has no Docker engine, so this is a walkthrough with no recorded output. It proves two things: names resolve only on a user-defined network, and data in a named volume outlives its container.

```bash
docker network create backend
docker volume create pgdata

docker run -d --name db --network backend \
  -e POSTGRES_PASSWORD=devpass \
  --mount type=volume,src=pgdata,dst=/var/lib/postgresql/data \
  postgres:16

# A throwaway client on the same network reaches the server by name.
docker run --rm --network backend -e PGPASSWORD=devpass postgres:16 \
  psql -h db -U postgres -c "create table notes(t text); insert into notes values ('kept');"

# Remove the server, then start a new one on the same volume.
docker rm -f db
docker run -d --name db --network backend \
  -e POSTGRES_PASSWORD=devpass \
  --mount type=volume,src=pgdata,dst=/var/lib/postgresql/data \
  postgres:16
docker run --rm --network backend -e PGPASSWORD=devpass postgres:16 \
  psql -h db -U postgres -c "select * from notes;"

# The same client on the default bridge cannot resolve the name.
docker run --rm -e PGPASSWORD=devpass postgres:16 psql -h db -U postgres -c "select 1;"
```

What to look for:

- If the first `psql` call runs before the new server accepts connections, it fails. Wait a few seconds and repeat it, or poll with `pg_isready`, as the Compose lesson's health check does.
- The `select` after the restart returns the row `kept`. The container is new, but the volume is the same.
- The last command fails with a host name error, because the default bridge has no DNS for container names.
- No `-p` flag appears anywhere. The database is reachable from the `backend` network and nowhere else.
- `docker network inspect backend` lists the containers attached and their IP addresses, and `docker volume inspect pgdata` shows where Docker keeps the data on the host.

Clean up with `docker rm -f db`, `docker volume rm pgdata` and `docker network rm backend`.

## Practice and self-review
1. Repeat the restart test with no `--mount` at all. Where did the data go? Find it with `docker volume ls`.
2. Publish the database with `-p 5432:5432`, then with `-p 127.0.0.1:5432:5432`. From another machine on your network, which one can connect?
3. Create `frontend` and `backend` networks. Attach a proxy to `frontend`, the database to `backend` and an API to both. Prove that the proxy cannot reach the database.
4. Bind-mount a host folder that does not exist yet, first with `-v` and then with `--mount`. Explain the difference in behaviour.
5. Write the commands to back up the `pgdata` database to a file on the host with `pg_dump`.

## References
- [Networking overview](https://docs.docker.com/engine/network/)
- [Volumes](https://docs.docker.com/engine/storage/volumes/)
- [Bind mounts](https://docs.docker.com/engine/storage/bind-mounts/)
- [Packet filtering and firewalls](https://docs.docker.com/engine/network/packet-filtering-firewalls/)
