## Networks and storage

**Networks:** containers on the same user-defined network reach each other by name.

```bash
docker network create appnet
docker run -d --name db --network appnet -e POSTGRES_PASSWORD=secret postgres:16
docker run --rm --network appnet postgres:16 psql -h db -U postgres -c 'select 1'
```

| Driver | Use |
|---|---|
| bridge | default, single host |
| host | share the host network stack (Linux) |
| overlay | multi-host (Swarm) |
| none | no networking |

## Storage

**Storage:** the container filesystem disappears with the container. Persist data with:

- **Named volumes** (managed by Docker): `-v pgdata:/var/lib/postgresql/data`
- **Bind mounts** (a host folder, good for dev): `-v ./src:/app/src`
- **tmpfs** (in-memory)

```bash
docker volume ls
docker volume inspect pgdata
```

**Practice:** Run Postgres with a named volume, insert a row, delete the container, start a new one with the same volume and confirm the row survives.