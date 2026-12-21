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

## D-004 · MinIO image (feat/00-setup) — PENDING OWNER DECISION
MinIO no longer publishes public Docker images (`minio/minio` on Docker Hub and `quay.io/minio/minio` both
refuse anonymous pulls). `docker-compose.yml` therefore reads the image from `MINIO_IMAGE` in `.env`.
Options: a maintained community build (e.g. `pgsty/minio`), building MinIO from its official source, or
another S3-compatible store. Storage code is S3-only, so any of these works without code changes.

## D-005 · Tooling details (feat/00-setup)
- Import alias `@/` → `src/` (shadcn's default). shadcn's generated components use its official `cn` package.
- TanStack Table is pinned to 8.21.3 as the PRD asks, although 9.x is now the npm `latest`.
- Excel handling uses ExcelJS: the `xlsx` (SheetJS) package on npm is frozen at 0.18.5 with known advisories.
- Database driver: `pg` (node-postgres), shared by Drizzle and Better Auth.
- Inter is self-hosted through `@fontsource-variable/inter` (no request to Google Fonts from an internal app).
- Host ports for Postgres and MinIO are configurable in `.env` (`POSTGRES_PORT`, `MINIO_API_PORT`,
  `MINIO_CONSOLE_PORT`) because 5432 is often already in use on developer machines.
- Page background is `#f6f8f9` as in the design (the PRD lists `#f8fafc`, which the design uses for table headers).
- The empty first migration is `src/db/migrations/<timestamp>_init`. Drizzle v1 writes one folder per migration.
