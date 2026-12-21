# Decisions

Choices made where the PRD was silent, or where it had to be adapted. Newest last. Each entry says what
was decided and why, so it can be revisited.

## D-001 · App shell follows the design, not the PRD text (feat/00-setup)
The PRD describes a top bar plus sidebar; the approved design has no top bar: the sidebar holds the logo
and product name at the top and the user (initials, name, role, Sign out) at the bottom. The PRD says to
match the design, so the app follows the design.

## D-002 · Biome instead of ESLint (feat/00-setup)
TypeScript 7 (required by the PRD) ships a new compiler API that `typescript-eslint` does not support
(peer range `<6.1`). Biome parses TypeScript itself, so `pnpm lint` uses Biome and `pnpm typecheck` uses
`tsc` 7. Biome also formats (`pnpm format`), replacing Prettier.

## D-003 · The app creates the evidence bucket (feat/00-setup)
Instead of a docker-compose job running `mc`, `src/lib/storage.ts` creates the private `S3_BUCKET` on first
use (`ensureBucket`). It works with any S3-compatible store and removes an extra container image.

## D-004 · RustFS instead of MinIO (feat/00-setup) — approved by the project owner
MinIO no longer publishes public Docker images and its community edition is no longer maintained. Compared
options (21 Dec 2026): SeaweedFS 4.59, RustFS 1.1.0, Garage 2.6.0. The owner chose **RustFS**
(`rustfs/rustfs:1.1.0`, Apache 2.0): closest to MinIO (same S3 behaviour, web console), simple to run.
It reached 1.0 only in Sept 2026, so keep it pinned and read release notes before upgrading. All storage
calls stay S3-generic in `src/lib/storage.ts`, so SeaweedFS or another S3 store can replace it with
only `docker-compose.yml`/`.env` changes. The storage keys double as the RustFS admin login.
`pnpm db:seed` creates the private bucket; `/api/health` only checks it exists.

## D-005 · Tooling details (feat/00-setup)
- Import alias `@/` → `src/` (shadcn's default). shadcn's generated components use its official `cn` package.
- TanStack Table is pinned to 8.21.3 as the PRD asks, although 9.x is now the npm `latest`.
- Excel handling uses ExcelJS: the `xlsx` (SheetJS) package on npm is frozen at 0.18.5 with known advisories.
- Database driver: `pg` (node-postgres), shared by Drizzle and Better Auth.
- Host ports for Postgres and storage are configurable in `.env` (`POSTGRES_PORT`, `STORAGE_API_PORT`,
  `STORAGE_CONSOLE_PORT`) because 5432 is often already in use on developer machines.
- Page background is `#f6f8f9` as in the design (the PRD lists `#f8fafc`, which the design uses for table headers).
- The empty first migration is `src/db/migrations/<timestamp>_init`. Drizzle v1 writes one folder per migration.

## D-006 · IBM Plex Sans and a refined type scale (feat/00-setup) — approved by the project owner
The design uses Inter with 26px bold page titles and 34px bold figures. After comparing Inter, IBM Plex
Sans, Public Sans and Geist on the real screens, the owner chose **IBM Plex Sans** (institutional, very
distinct digits) with a calmer scale: page title 24px semibold (-1.5% tracking), card title 15px
semibold, stat figure 30px semibold, body 14px, secondary 13px, captions 12px, and tabular figures
everywhere so dates and counts line up. Weights are limited to 400/500/600. The font is self-hosted
through `@fontsource-variable/ibm-plex-sans`. Layout, colours and wording of the design are unchanged.
