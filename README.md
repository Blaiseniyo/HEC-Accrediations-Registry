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
#  - MINIO_IMAGE: the MinIO image to run (see docs/DECISIONS.md, D-004)
#  - POSTGRES_PORT / MINIO_*_PORT: change them if those ports are already used, and update DATABASE_URL / S3_ENDPOINT

docker compose up -d     # PostgreSQL 17 and MinIO
pnpm install
pnpm db:migrate
pnpm db:seed
pnpm dev                 # http://localhost:3000
```

Check the services: `curl http://localhost:3000/api/health` should return `{"ok":true,"database":true,"storage":true}`.
MinIO's console is at http://localhost:9001 (user and password are `S3_ACCESS_KEY` / `S3_SECRET_KEY`).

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
