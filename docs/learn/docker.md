# Docker & Containers — Notes & Interview Prep

> Grounded in Fin-Folio's [docker-compose.yml](../../docker-compose.yml).

## 1. Core Concepts

- **Image**: Read-only blueprint/template of a filesystem + startup command (e.g. `postgres:17-alpine`). Built in immutable layers; cached for fast pulls/builds.
- **Container**: A live, running instance of an image. Uses Linux kernel primitives (**namespaces** for process/network/FS isolation, **cgroups** for CPU/memory limits). Containers share the host Linux kernel — unlike VMs, they don't boot a full guest OS, so they start in milliseconds.
- **OrbStack (macOS)**: Containers require a Linux kernel. On macOS, OrbStack (or Docker Desktop) runs a lightweight Linux VM transparently and exposes the standard `docker` CLI + container ports to `localhost`.
- **Volume**: Persistent storage managed by Docker outside a container's ephemeral writable layer. If you destroy/recreate the container, data inside a **named volume** survives (`docker compose down` keeps volumes; `docker compose down -v` deletes them).
- **Port Mapping (`host:container`)**: Exposes a port inside the isolated container network to your host machine (`5432:5432` maps host port `5432` → container port `5432`). Only one process can bind a given host port at a time (e.g. Postgres.app vs Docker Postgres).

## 2. Fin-Folio's `docker-compose.yml` Explained

```yaml
services:
  postgres:
    image: postgres:17-alpine # Official Postgres 17 on minimal Alpine Linux (~80MB)
    container_name: fin-folio-db # Predictable name for docker logs/exec
    restart: unless-stopped # Auto-restart on crash/reboot unless manually stopped
    environment: # First-boot init vars (ignored if volume already initialized)
      POSTGRES_USER: finfolio
      POSTGRES_PASSWORD: finfolio
      POSTGRES_DB: finfolio
    ports:
      - '5432:5432' # Host 5432 -> Container 5432
    volumes:
      - fin-folio-db-data:/var/lib/postgresql/data # Persists DB files across restarts
    healthcheck:
      test: ['CMD-SHELL', 'pg_isready -U finfolio -d finfolio']
      interval: 5s
      timeout: 3s
      retries: 5
```

- **Why Docker only wraps Postgres here**: Running Postgres in Docker guarantees every developer gets the exact same Postgres 17 version and `finfolio` DB without polluting macOS, while running `apps/core` and `apps/web-app` natively gives instant HMR, fast TypeScript watch, and clean debugging.

## 3. Essential Commands

```bash
docker compose up -d              # Start services in detached (background) mode
docker compose ps                 # Show running containers + health status
docker compose logs -f postgres   # Stream Postgres logs
docker exec -it fin-folio-db psql -U finfolio -d finfolio  # Open psql inside container
docker compose stop               # Stop containers (keeps containers + data)
docker compose down               # Remove containers/networks (keeps named volumes)
docker compose down -v            # Remove containers AND volumes (wipes DB!)
```

## 4. Interview Q&A

- **Container vs Virtual Machine?**
  VMs virtualize hardware and run a full guest OS per instance (GBs of RAM, slow boot). Containers share the host Linux kernel and isolate processes using **namespaces** and **cgroups** (MBs of RAM, millisecond startup).
- **What happens to data when a container stops or is removed?**
  The container's writable layer is ephemeral — `docker rm` wipes it. Databases must mount a **named volume** (or bind mount) so data outlives the container.
- **Why does `POSTGRES_DB` only work on the first run?**
  The official `postgres` entrypoint only runs initialization scripts when `/var/lib/postgresql/data` is empty. Once the named volume is populated, changing `POSTGRES_DB`/`POSTGRES_PASSWORD` has no effect unless you recreate the volume (`down -v`).
- **What is a Docker healthcheck and why use it?**
  A container being "running" doesn't mean the app inside is ready to accept connections. `pg_isready` lets Docker (and `depends_on: condition: service_healthy`) know Postgres is actually accepting queries.

- **How do you completely wipe and reset a Docker Postgres database vs wiping only user rows?**
  - **Full clean reset**: `docker compose down -v` stops `fin-folio-db` and deletes the named volume `fin-folio-db-data` (the `-v` flag removes volumes), then `pnpm run setup` recreates the container, runs migrations `0000`–`0007`, and re-seeds the 56 system categories. _(Use `pnpm run setup`, not `pnpm setup` — `pnpm setup` is a built-in pnpm CLI command.)_
  - **Fast user-data wipe only**: `docker exec fin-folio-db psql -U finfolio -d finfolio -c "DELETE FROM user_identities;"` removes all users and cascades to their accounts/transactions/budgets/loans while keeping the 56 seeded system categories (`user_identity_id IS NULL`). Avoid `TRUNCATE TABLE user_identities CASCADE` here, because PostgreSQL `TRUNCATE ... CASCADE` empties entire referencing tables including the system categories.
