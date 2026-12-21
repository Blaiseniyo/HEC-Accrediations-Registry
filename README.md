# HEC Accreditation Registry

Internal web app where Rwanda's Higher Education Council records accredited higher learning institutions,
their programs, review dates and evidence, with a dashboard on top.

- Requirements: [`docs/PRD.md`](docs/PRD.md)
- Approved screens: [`docs/design/`](docs/design) (open any `.dc.html` file in a browser)
- Decisions: [`docs/DECISIONS.md`](docs/DECISIONS.md)
- Rules for contributors and AI agents: [`AGENTS.md`](AGENTS.md)

## Requirements

- Node.js 22 or newer
- pnpm 10 or newer (`corepack enable`)
- Docker with Docker Compose

## Run locally from a clean clone

```bash
cp .env.example .env
# Edit .env:
#  - BETTER_AUTH_SECRET: run `openssl rand -base64 32`
#  - S3_SECRET_KEY: a strong secret (it is also the storage admin password)
#  - POSTGRES_PORT / STORAGE_*_PORT: change them if those ports are already used, and update DATABASE_URL / S3_ENDPOINT

docker compose up -d     # PostgreSQL 17 and RustFS (S3-compatible storage)
pnpm install
pnpm db:migrate
pnpm db:seed             # evidence bucket, first admin (SEED_ADMIN_* in .env) and, in development,
                         # three test users (officer@, clerk@, leadership@hec.gov.rw; password printed)
pnpm dev                 # http://localhost:3000
```

Check the services: `curl http://localhost:3000/api/health` should return `{"ok":true,"database":true,"storage":true}`.
The RustFS console is at http://localhost:9001/rustfs/console/ (sign in with `S3_ACCESS_KEY` / `S3_SECRET_KEY`).

## Deploy with Docker

`Dockerfile` and `docker-compose.prod.yml` run the app, PostgreSQL 17 and RustFS on one server. Only the app
and the storage API are published, on `127.0.0.1`, for a reverse proxy with HTTPS in front.

1. Create `.env.prod` next to the compose file (never commit it):

   ```bash
   POSTGRES_PASSWORD=...              # openssl rand -hex 24
   BETTER_AUTH_SECRET=...             # openssl rand -base64 32
   APP_URL=https://registry.hec.gov.rw
   STORAGE_URL=https://files.registry.hec.gov.rw
   S3_ACCESS_KEY=hec-storage
   S3_SECRET_KEY=...                  # openssl rand -hex 24
   SEED_ADMIN_EMAIL=admin@hec.gov.rw
   SEED_ADMIN_PASSWORD=...            # change it after the first sign-in
   # Optional: APP_PORT (3000), STORAGE_PORT (9000), S3_BUCKET, ALLOWED_EMAIL_DOMAIN
   ```

2. Start, or update after a `git pull`:

   ```bash
   docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
   ```

   The one-off `setup` service applies migrations and seeds (bucket, RQF levels, first administrator) before
   the app starts. It is safe to run on every deploy. Production never creates the sample users or records.

3. Reverse proxy (nginx shown):
   - `APP_URL` → `127.0.0.1:${APP_PORT}`, with `proxy_set_header X-Real-IP $remote_addr;`. The sign-in
     limit keys on it; it must be **overwritten**, never passed through from the client.
   - `STORAGE_URL` → `127.0.0.1:${STORAGE_PORT}`, with `proxy_set_header Host $host;` and
     `client_max_body_size 25m;`. Browsers upload and download evidence there directly through 5-minute
     signed links, so this address must be reachable by staff browsers. The bucket stays private.

4. Check: `curl https://registry.hec.gov.rw/api/health` returns `{"ok":true,"database":true,"storage":true}`.

### Backups

Back up **both** the database and the storage volume, at the same time: the database records which files
exist, the storage holds them. Keep copies off the server, and test a restore regularly.

```bash
# Database (nightly), a compressed custom-format dump
docker compose -f docker-compose.prod.yml exec -T postgres \
  pg_dump -U hec -d hec_registry -Fc > backups/hec_registry_$(date +%F).dump

# Evidence files: copy the storage volume (or mirror the bucket with any S3 tool, e.g. `mc mirror`)
docker run --rm -v hec-registry_storagedata:/data -v "$PWD/backups":/backup alpine \
  tar czf /backup/storage_$(date +%F).tar.gz -C /data .
```

Restore into a stopped app:

```bash
docker compose -f docker-compose.prod.yml stop app
docker compose -f docker-compose.prod.yml exec -T postgres \
  pg_restore -U hec -d hec_registry --clean --if-exists < backups/hec_registry_YYYY-MM-DD.dump
docker run --rm -v hec-registry_storagedata:/data -v "$PWD/backups":/backup alpine \
  sh -c "rm -rf /data/* && tar xzf /backup/storage_YYYY-MM-DD.tar.gz -C /data"
docker compose -f docker-compose.prod.yml start app
```

### Housekeeping

Uploads that were started but never saved leave unrecorded objects in storage. Remove those older than a day
with a weekly cron job (`--dry-run` lists them first):

```bash
docker compose -f docker-compose.prod.yml run --rm setup pnpm storage:cleanup
```

## Scripts

| Script | What it does |
| --- | --- |
| `pnpm dev` | Development server on port 3000 |
| `pnpm build` / `pnpm start` | Production build / run it |
| `pnpm typecheck` | TypeScript 7 type check |
| `pnpm lint` / `pnpm format` | Biome lint / format and fix |
| `pnpm test` | Unit tests (Vitest) |
| `pnpm db:generate` | Create a migration from schema changes |
| `pnpm db:migrate` | Apply migrations |
| `pnpm db:seed` | Seed (idempotent) |
| `pnpm db:reset` | Drop, migrate and seed (refuses in production) |
| `pnpm storage:cleanup` | Remove stored files that were never saved (older than 24 h; `--dry-run` lists them) |
