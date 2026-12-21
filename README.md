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

## Deployment notes

Run the app behind a reverse proxy that **overwrites** `X-Real-IP` with the client address
(nginx: `proxy_set_header X-Real-IP $remote_addr;`). The sign-in limit keys on it; without it every
request counts as one unknown address, which still works but is stricter.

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
