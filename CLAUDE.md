# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Purpose
MedalHang: runners find races, plan a season (A/B/C priorities, target times) and keep a medal wall. Pet project by the repo owner to grow full-stack skills. Claude writes the code, including domain logic, but works as a mentor: for every change, explain what happens where (which files, how the pieces connect, why this approach and what the trade-offs are), so the owner learns from each change. What is built vs planned: `docs/ROADMAP.md`.

## Conventions
- TypeScript strict everywhere (also `noUncheckedIndexedAccess`). No `any`.
- Validate every external input (body, query, params) with Zod via `parse()` from `apps/api/src/lib/http.ts`.
- Input schemas and API types live in `packages/shared`. Add them there first, then use on both sides.
- API module layout: `modules/<name>/routes.ts` (HTTP only) + `service.ts` (logic + DB).
- Throw `HttpError(status, message)` for expected errors. Never leak internals in 500s.
- Auth: `requireUser(req)` / `requireRole(req, "admin")`. Ownership checks in services.
- DB changes: edit `apps/api/src/db/schema.ts` → `pnpm db:generate` → commit the SQL migration.
- Every new endpoint gets integration tests in `apps/api/test` (happy path, 400, 401/403, 404).
- Web: server state via TanStack Query, filters in URL search params, accessible forms (labels, `role="alert"` for errors).
- Colors only via CSS variables in `apps/web/src/styles.css`; every color needs a value in both the light `:root` and `:root[data-theme="dark"]` blocks.
- Docs are in English. Architecture diagrams (Mermaid, C4) live in `docs/architecture/`, decisions as ADRs in `docs/decisions/`. A PR that changes the architecture (new module, table, external service) updates the matching diagram; a significant decision gets a new numbered ADR (never edit an accepted one, supersede it).
- After changing code, run the `verify` skill (`.claude/skills/verify`) before calling the work done or committing: review (by the independent read-only `reviewer` subagent for API, DB, auth or large changes), test-integrity check, typecheck and tests. A Stop hook in `.claude/settings.json` enforces it. A failing test is evidence about the code: change a test only with a stated reason.

## Commands
Run from the repo root (pnpm workspace, Node ≥22).
- `pnpm dev`: API on :3000 + web on :5173
- `pnpm typecheck`, `pnpm build`
- `pnpm test`: API integration tests (Vitest) · `pnpm e2e`: Playwright
- `pnpm db:up` (Postgres in Docker), `pnpm db:generate`, `pnpm db:migrate`, `pnpm db:seed`
- Single API test: `pnpm --filter @medalhang/api exec vitest run test/races.test.ts -t "paginates"`; watch mode: `pnpm --filter @medalhang/api test:watch`
- Single e2e test: `pnpm --filter @medalhang/web exec playwright test -g "admin adds a race"`
- No linter or formatter is set up yet; `pnpm typecheck` is the static check.

## Architecture
- **Shared contracts:** `@medalhang/shared` is consumed as TypeScript source (no build step). API validates with its Zod schemas; web uses the inferred types.
- **API app factory:** `buildApp({ db, webOrigin })` in `apps/api/src/app.ts` is used by both `server.ts` and tests. It registers cookies/CORS, the auth plugin, the central error handler (maps `HttpError` and Fastify 4xx to `{ error, details }`, everything else to a generic 500), then each module's routes. A new module must be wired in here.
- **Request id:** `lib/request-id.ts` gives each request an id (a valid incoming `x-request-id`, else a UUID). It is `req.id`, the `reqId` on every `req.log` line, the `x-request-id` response header and `requestId` in 500 bodies. Log through `req.log`, not `console`, to keep it.
- **Auth:** server-side sessions. The `mh_session` httpOnly cookie holds a random id; `plugins/auth.ts` resolves it into `request.user` in a `preHandler` hook on every request.
- **Services** are factories taking `db` (`createRaceService(db)`); they return API types from `@medalhang/shared`, not raw rows.
- **ESM:** API imports use `.js` extensions on relative paths.
- **Web:** `apps/web/src/api.ts` is the typed fetch client (throws `ApiRequestError` with status + field `details`). Vite proxies `/api` to :3000, so the browser is same-origin and cookies need no CORS setup in dev.
- **Theme:** an inline script in `apps/web/index.html` sets `data-theme` on `<html>` before first paint (saved choice in `localStorage["mh-theme"]`, else `prefers-color-scheme`); `src/theme.ts` toggles it. Keep the storage key in sync in both places.

## Testing details
- API tests run against the real `medalhang_test` database (`TEST_DATABASE_URL`). `test/global-setup.ts` migrates it; files run sequentially because they share the DB.
- `test/helpers.ts`: `setupTestApp()` gives `{ app, db, reset, close }` and tests call the app via `app.inject()`; `loginAs(app, db, role)` returns a session cookie header. **When adding a table, add it to the `TRUNCATE` in `reset()`.**
- e2e is isolated from dev: its own `medalhang_e2e` DB and ports (API 3100, web 5174), fresh servers every run. The API `e2e:serve` script runs `src/db/prepare-e2e.ts` (create DB if missing → migrate → truncate all public tables → seed) before starting. The script refuses any DB whose name doesn't end in `_e2e`. Tests can rely on the seed data, and on nothing left over from earlier runs. First run locally needs `pnpm --filter @medalhang/web exec playwright install chromium`.
- `medalhang_test` is created by `docker/init-test-db.sql` only when the Docker volume is first initialised; on an older volume it is missing (`docker compose down -v` recreates it and wipes data). CI creates it explicitly.
- The seed is idempotent by race name, scoped to races created by the seed admin (demo dates are relative to today and slugs contain the year). Demo admin: `admin@medalhang.local` / `admin12345`.
