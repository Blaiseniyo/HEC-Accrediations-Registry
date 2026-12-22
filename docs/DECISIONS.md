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

## D-006 · IBM Plex Sans and a refined type scale (feat/00-setup) — approved by the project owner; font replaced by D-021
The design uses Inter with 26px bold page titles and 34px bold figures. After comparing Inter, IBM Plex
Sans, Public Sans and Geist on the real screens, the owner chose **IBM Plex Sans** (institutional, very
distinct digits) with a calmer scale: page title 24px semibold (-1.5% tracking), card title 15px
semibold, stat figure 30px semibold, body 14px, secondary 13px, captions 12px, and tabular figures
everywhere so dates and counts line up. Weights are limited to 400/500/600. The font is self-hosted
through `@fontsource-variable/ibm-plex-sans`. Layout, colours and wording of the design are unchanged.

## D-007 · Sign-in, sessions and their limits (feat/01-auth)
- **Session length.** Better Auth makes "not remembered" sessions last one day. A `session.create.before`
  hook shortens them to the PRD's **8 hours**; "Keep me signed in" keeps the 30-day session, which slides
  forward once a day while in use. No session cookie cache, so a revoked or disabled user is out on the
  next request.
- **Rate limit.** Better Auth's built-in limiter counts requests per IP and path, not attempts per account.
  `src/lib/sign-in-limit.ts` counts attempts in Postgres: 5 per email + IP (the PRD rule) and 20 per email
  from any IP, so rotating addresses does not help, both within 15 minutes of the first. Each attempt is
  reserved with one atomic upsert **before** the password is checked, so parallel requests cannot slip past.
  A blocked attempt gets "Too many failed sign-in attempts. Try again in N minutes."
- **No lock-out of staff by outsiders.** An address that signed in to an account in the last 30 days
  (`trusted_sign_in`) skips the per-email limit (the 5-per-address limit still applies); an unknown address
  (no `X-Real-IP`) is never trusted. Feat/02 must clear an account's entries when its password is reset or
  it is disabled, so staff on their usual network can always sign in. A
  success clears only its own email + IP counter; the per-email counter expires on its own, so a real
  sign-in does not give an attacker fresh guesses. Only a staff member on a brand-new address can be held
  up, for at most 15 minutes, during an attack on their account.
- **Client IP** is read only from `X-Real-IP`. `X-Forwarded-For` can be written by the client, so it is
  ignored. In production the reverse proxy must overwrite `X-Real-IP` with the connecting address (README).
- **Post-sign-in redirect** is parsed with `new URL()` the way a browser does and must stay on our origin,
  so tricks such as `/\t/evil.example` (browsers drop the tab) or `/.//evil.example`
  (collapses to `//evil.example`) fall back to `/`.
- **Messages.** Unknown email and wrong password both show "Email or password is incorrect." A disabled
  user with the right password sees "Your account is disabled. Contact the ICT unit." (they already proved
  the password, so this reveals nothing).
- **Unused endpoints switched off:** sign-up, update/delete user, change email, password-reset request.
  Accounts and passwords are managed by administrators (feat/02).
- **"Forgot password?"** in the design has no target; it reveals "Contact the ICT unit to reset your password."
- **Pages are sent with `Cache-Control: no-store`**, so after sign-out the Back button cannot show cached
  records. Cross-site POSTs are refused by TanStack Start's CSRF middleware.
- **Sign-in page figures** are public aggregate counts. They show 0 until institutions and programs exist
  (feat/03, feat/10).
- **No dark theme:** the `dark:` variant applies only under a `.dark` class, so shadcn inputs no longer turn
  grey on machines set to dark mode.
- First administrator: `pnpm db:seed` creates it from `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` (name
  "System Administrator"); it does nothing if that email already exists.

## D-008 · Users and access (feat/02-users-access)
- **Invite and reset links are shown to the administrator to copy.** No email server is configured, so after
  "Add user", "Resend invite" or "Reset password" a dialog shows the one-time link (valid 72 hours, shown only
  once; only its hash is stored). The panel subtitle therefore says "They get a link to set their password."
  instead of the design's "They get an email…". SMTP can be added later without changing the flow.
- **Row actions live in the edit panel.** The design shows only a pencil per row. It opens the same panel in
  edit mode, which adds an "Account" section: Resend invite / Reset password and Disable / Enable user
  (disabling asks for confirmation). The table layout is unchanged.
- **Status** shows Active, Invited (no password set yet) or Disabled. "N people have access" counts active users.
- **No escalation through Users & access.** Users & access edit can be given to non-administrators (PRD
  §6), but they can only grant, change, disable or invite people whose access is within their own, never
  administrators (`isWithin` in `src/lib/roles.ts`); their role templates are trimmed to their own access and
  boxes beyond it are disabled. **Resetting an existing password is for administrators only**, because the link
  lets its holder sign in as that user. Nobody can change their own role, access or status. Together with the
  last-active-administrator check (taken under a database lock so two admins cannot demote each other at once)
  the system always keeps an administrator.
- **Email cannot be changed** after a user is created: it is their sign-in identity. Create a new user instead.
- **Disabling** deletes the user's sessions (signed out on their next request), cancels open links and forgets
  their trusted sign-in addresses (D-007). **Setting a password** also signs out every session and forgets
  trusted addresses. A reset link does not change the current password until it is used.
- **Landing page:** users without the Overview are sent to the first page they can open; with none, to the
  no-access page. Programs have no page of their own, so they are not a landing page.
- **Server function validation answers 400** through `validated(schema)`; missing rights answer 403 and a lost
  session 401.
- **Page widths follow the design per screen** (forms 860px, lists 1120px, Users and Import 1240px) through
  the `Page` component, instead of one width for the whole app.
- **Audit log** table created now (PRD §4) because user changes must be audited; `actor_id` is set to null if a
  user row is ever removed, so history is kept.
- Development test users (PRD §8) share the printed password `registry-test-2026`; they are never created when
  `NODE_ENV=production`.

## D-009 · Core schema and review rules (feat/03-core-schema)
- **Next review dates are generated columns**, as the PRD prefers; Postgres accepted both expressions. They are
  built from the same constants as `src/lib/review.ts`, and a test compares them with the TypeScript functions
  for every seeded record.
- **"Today" is the date in Kigali** (`todayIso()` in `src/lib/dates.ts`), so a server on UTC does not show
  yesterday's statuses between 00:00 and 02:00. SQL status helpers take that date as a parameter, so the
  database and the app always judge against the same day.
- **Due within 12 months** means from today up to, but not including, the same date next year. A review due
  today is "Due within 12 months"; a review due yesterday is "Overdue".
- A not-approved program still has a calculated next review date; its status is "Not approved" whatever the
  date says, as PRD §5 orders the rules.
- **Evidence verdicts may be empty** (null = not recorded yet); the database allows it, the forms decide later.
- **Placeholder institutions** have the main campus "sample", which is what the design shows on their line
  ("AIT · Public · sample"). There is no extra column for it.
- **AUCA in the development seed** uses the 18 programs shown in the approved design (PRD §8 asks for AUCA
  "typed from the template's structure"). They are already in the repository as part of the design files and
  are created only when `NODE_ENV` is not production. The real spreadsheet is still never committed.
- **Sample program dates are set relative to the day the seed runs**, so every review status (and the design's
  overdue counts per institution) appears whenever the database is reset. Seed data is setup, not user
  changes, so it is not written to the audit log.
- Evidence files point to their institution or program with `on delete restrict` (records are only soft
  deleted). Storage keys are `programs/<id>/evidence_1/<file id>.pdf` and the like (`src/lib/evidence.ts`).
- `import_batches` also gets `updated_at`, like every other table (PRD §4).
- The sign-in page figures are now real counts (non-deleted institutions and programs; programs overdue).
- Tests that need the database (`tests/review-sql.test.ts`) read `.env` and are skipped when no
  `DATABASE_URL` is set.

## D-010 · Dates shown as YYYY-MM-DD — decided by the project owner
The design and PRD show dates as "26 Oct 2020". The owner asked for the numeric format; with a four-digit year
(e.g. `2020-10-26`, `1980-11-19`) so old accreditation dates cannot be misread. All display goes through
`formatDate()` in `src/lib/dates.ts`, so screens built later use it automatically. Dates are still stored as
ISO `date` values; date pickers and the Excel import are unaffected.

## D-011 · Institutions view (feat/04-institutions-view)
- The institutions list is loaded in one aggregate query and filtered, searched and paged (25) in the browser;
  HEC has tens of institutions. Filters live in the address so Back keeps them.
- "Review overdue" tab = the institution's own next institutional review has passed.
- Programs on an institution are ordered by level, then name (imported rows share a timestamp).
- Not-approved programs show "—" as next review, as in the design. The design's note about assumed durations
  is left out: durations are now stored per program.
- Evidence file names are shown as text; presigned download links come with step 08.
- Users without programs view see the institution's counts but not its program rows.
- Placeholder pages (with the right permission checks) stand in for Add/Edit institution, Add/Edit program,
  Program details and Import until their steps. A shared 404 page was added.

## D-012 · Institutions add, edit, remove (step 05)
- The design's institution evidence slots each have an "Evidence issue detail" box, but the PRD data model has
  no such column for institutions (only programs have `evidence_issue_detail`). The boxes are left out.
- Fields are checked on blur and on submit with the shared Zod schema; the form sends the raw values and the
  server parses them with the same schema. Invalid data sent directly answers 400 with the first problem.
- Duplicate names and acronyms are caught by the database's unique indexes and shown as field errors.
- Change history lists create, field changes (by label), removal and imports, with the person and date.
- Leaving a form with unsaved changes asks first (in-app navigation and browser reload/close).
- Remove explains how many programs block it and links to them; the server refuses as well.

## D-013 · Programs (step 06)
- The Add/Edit program forms include **Approval status** (Approved / Not approved), which the PRD lists but the
  design omits; it sits next to "Revision submitted / scheduled".
- The design shows an "Evidence issue detail" box in each program evidence slot; the data model has one
  `evidence_issue_detail` per program, so the form has one "Evidence issue detail" box under both slots, as
  the PRD describes. The program page shows it under the evidence when filled in.
- "Revision submitted / scheduled" offers Yes, No and Not recorded (null), since imported rows can be empty.
- Choosing a level fills the duration from that level's default while the duration is still empty.
- A program can be moved to another institution from Edit (the institution select is editable, as designed).
- Removing a program returns to its institution page.

## D-014 · Comments (step 07)
- Anyone who can view programs can comment; no edit rights are needed (PRD §5). Comments are never edited.
- "Any comment?" on Add program sits in the Evidence card, as in the design, and is saved as the program's
  first comment in the same transaction. Comments imported from Excel show as "Imported from Excel".
- The Comments card appears on the program page and on Edit program, oldest first. On Edit program it posts on
  its own, separately from Save changes.

## D-015 · Evidence files (step 08)
- Files chosen in Add/Edit forms are uploaded **after the record is saved** (a new record has no id to store
  them under before that). A chosen file shows "Uploaded when you save" with Undo, and counts as an unsaved
  change. If a file fails after the record saved, the record stays saved and a toast names the file and reason.
- Flow: the server checks edit rights, owner, `.pdf` name and size (≤ 20 MB) and returns a 5-minute presigned
  PUT whose signature fixes the content type and length; the browser sends the file straight to storage; the
  server then reads the stored bytes, checks the `%PDF-` signature, stores the SHA-256 and records the file.
  A file that fails the check is deleted at once. Keys are built from ids only.
- The browser uploads to `pending/<file id>.pdf`. After the check the server writes the exact bytes it checked
  to the final key (which no browser ever gets an upload URL for) and deletes the pending copy, so a file
  cannot be swapped after it was checked (security review finding).
- The bucket gets a CORS rule for the app's own origin (`BETTER_AUTH_URL`), set with the standard S3 API in
  `ensureBucket`. In production `S3_ENDPOINT` must be reachable from staff browsers (see README).
- Replacing a file keeps the old one (`is_current = false`) in the table and in storage. The change is logged
  on the institution or program ("Changed evidence 1 file"), so it appears in the record's change history.
- Download links ask for a 5-minute URL only when clicked, so links on an open page never go stale.
- `pnpm storage:cleanup [--dry-run]` deletes stored objects older than 24 hours that no evidence record
  points to (abandoned uploads). Recorded files, current or replaced, are never deleted.

## D-016 · Import data (step 09)
- **Ownership for new institutions.** `institutions.ownership` is required, but the HEC spreadsheet has no
  Ownership column. When the file has no Ownership column and holds institutions not yet in the registry,
  the Match columns step shows an **Ownership** card (Public / Private) next to Program duration; until one is
  chosen, Check rows reports an error for each new institution. Existing institutions keep their ownership.
  This card is not in the approved design; it is the smallest addition that lets the real file import.
- **Templates.** "Programs template" has the HEC spreadsheet's own headers (without the calculated columns);
  "Institutions template" has Name, Acronym, Ownership, Main campus, accreditation date and last review date.
  Extra columns (Acronym, Ownership, Main campus, Last institutional review date, Program duration) are
  matched when present; a duration column overrides the per-level default.
- **Flow.** The file is uploaded straight to storage (`imports/<batch id>/original.xlsx|csv`, presigned 5-minute
  PUT, ≤ 10 MB); every later step re-reads it on the server (a small in-memory cache avoids re-parsing while
  columns are matched). Only the first sheet is read; the header row is the first row with two or more cells.
- **Check rows** reuses the form schemas for names and acronyms. Errors: unknown level, unreadable or future
  date, unknown verdict or Yes/No, missing program name, program row before any institution, the same program
  and level twice, revision before first accreditation, new institution without accreditation date or
  ownership. Warnings: evidence answered No, program with no dates, conflicting institution details.
- **Commit** runs in one transaction: institutions upserted by `lower(name)`, programs by
  `(institution, lower(name), level)`, only fields whose column is in the file. Imported comments are not
  added twice when the same file is imported again. Audit entries use action `import` and the file name, so the
  history shows "Imported from <file>". A database refusal (e.g. an acronym already used by another
  institution) rolls everything back, records the batch as failed and says "Nothing was imported."
- Size limits beyond the 10 MB upload: an .xlsx may inflate to at most 100 MB (each entry is inflated with a
  hard output limit before ExcelJS reads the file; declared sizes are not trusted). The ZIP must be laid out
  plainly (entries cover every byte before the directory exactly once, the end record is last, no ZIP64), so
  ExcelJS cannot find entries the check did not see; checked against 78 real workbooks: every one ExcelJS can
  read and that stays under the limit passes. A sheet may have at most
  20,000 rows (by last row number; CSV line breaks LF, CRLF or CR) and 200 columns (security review findings).
- The `validated` batch status is not used: batches are recorded when imported (committed) or failed.
- "Past imports" (last 20) is shown to everyone who can view Import data; the wizard needs edit.

## D-017 · Overview (step 10)

- Every figure is a SQL aggregate run in parallel (no program rows are loaded); the status counts use the same
  `programStatusSql` as the lists, so the dashboard and the tables always agree.
- "Programs by level" and the status bar are plain HTML bars, as drawn in the design, not Recharts: they are
  simple proportions and need no axes or tooltips. Recharts stays available if a real chart is needed later.
- The institutions card lists the 10 institutions with the most overdue program reviews ("View all →" opens
  the full list). People without Institutions view see the figures but no View/row links.
- "Download report" builds an .xlsx with two sheets: Figures (totals, review status with shares, levels) and
  Institutions (every institution, not only the top 10).
- The overview query is cached under the `institutions` key, so any save that refreshes institutions also
  refreshes the figures.
- `cn` is configured with the app's own text sizes (`text-stat`, `text-small`…); without it, a size class and
  a colour class on one element cancelled out (the red overdue number lost its size).

## D-018 · Production build and deployment (step 11)

- `pnpm build` forces `NODE_ENV=production`: Vite otherwise takes `NODE_ENV=development` from `.env` and emits
  development JSX, which fails at run time ("jsxDEV is not a function").
- The runtime image holds only `.output` (the built server bundles its dependencies) and runs as `node`.
  Migrations and the seed need drizzle-kit and tsx, so a one-off `setup` service runs them from the build stage
  before the app starts, on every deploy.
- `S3_PUBLIC_ENDPOINT` (optional): the address browsers use for signed links when it differs from the one the
  server uses (in Docker the server reaches `http://storage:9000`). Signing needs no network call.
- Storage and app ports are published on 127.0.0.1 only; a reverse proxy with HTTPS is expected in front.
  The RustFS console is off in production.
- The PRD says MinIO; the stack uses RustFS (D-004). Backups cover the database (`pg_dump -Fc`) and the
  storage volume, taken together (README).

## D-019 · Accessibility and page states (step 11)

- Checked every screen with axe-core 4.11 (WCAG 2.0/2.1 A and AA plus best practices), the engine behind the
  Lighthouse accessibility score, as an editor, the clerk, the admin and signed out: no violations remain.
- The secondary text colour is `#5f6d84` instead of the design's `#64748b`: the design's grey reached only
  4.46:1 on the page background (#f6f8f9), under the 4.5:1 minimum. The difference is barely visible.
- The sign-in and set-password pages are wrapped in `<main>` (the signed-in shell already had one).
- The Overview has a loading skeleton like the other pages; the unused "coming soon" placeholder is removed.

## D-020 · Programs list paging and evidence viewer (owner request)

- An institution's programs table draws 10 rows (owner's choice; first 18), then 5 more each time its end scrolls into view; a
  "Show more" button does the same for keyboard users. The rows already arrive with the institution (the header
  and filter counts need them all), so only drawing is paged: the counts stay exact and nothing is fetched twice.
  If an institution ever has thousands of programs, page on the server instead.
- An uploaded evidence file is a tile that opens the PDF in a viewer wherever it is clicked (one real button whose
  click area covers the tile), with a "View" eye label, a hover and focus highlight, and a separate download
  icon above the click area. The tile has two rows (label and verdict; file name and actions) so long Excel
  labels still fit in the narrow program-page column. The viewer is a dialog holding the browser's PDF viewer, with
  "Open in new tab" and "Download". The PDF comes straight from storage through a 5-minute signed link marked
  `inline` and typed `application/pdf`; it is served from the store's address, never the app's, so a PDF
  cannot run in the app's origin. The same permission check as downloads applies.

## D-021 · Poppins replaces IBM Plex Sans — owner request

- The owner found IBM Plex Sans generic and asked for the font of a reference product they like, which uses
  Poppins at weights 400, 500 and 600. Poppins is open source (SIL OFL 1.1), self-hosted through
  `@fontsource/poppins` (only those three weights are loaded); the type scale and weights are unchanged.
- Poppins has no tabular figures (`tnum` has no effect), so digits differ in width: number columns stay
  right-aligned so they line up on their right edge. Poppins is also wider than Plex, so some long labels now
  wrap onto two lines; no screen overflows.
- Sonner's stylesheet sets its own system font on notifications; the Toaster passes `var(--font-sans)` inline so
  they use Poppins too. A scan of every screen (signed in and out, select menus, field errors, dialogs,
  notifications) found no text in another font.

## D-022 · Neutral greys and reference sizes — owner request

- Colours and sizes measured from the owner's reference product (Poppins, D-021):
  - Text: main text pure black; secondary text and the notes under titles `oklch(0.44 0 0)` (about 7:1 on the
    page); sidebar menu `#666666`.
  - Surfaces: page background `oklch(0.99 0 0)`; light fills `oklch(0.97 0 0)` and `oklch(0.94 0 0)`.
  - Lines: borders `oklch(0.92 0 0)`; field outlines `oklch(0.87 0 0)`.
  - The brand teal, the status colours and the teal-tinted hover stay as they were; only the blue-tinted slate
    greys are gone (they replaced the darkened `#5f6d84` of D-019).
- Sizes: page subtitles 14/20 (`text-sm`); secondary text and card notes 12/16 (`text-small`); card titles
  16/24 semibold (`text-card-title`). Page titles stay 24px: the reference's only larger heading is a 48px
  banner title, which this app's layout does not have.

## D-023 · No explanatory notes under tables — owner request

- The design's footnotes under the programs table (evidence column names, next-review formula), the Overview's
  institutions table (institutional review formula) and the Institutions list (click hints, review formula,
  "sample" meaning) are removed. The rules still live in `src/lib/review.ts`; the card subtitles that explain
  the figures stay.
