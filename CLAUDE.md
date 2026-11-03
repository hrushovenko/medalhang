# CLAUDE.md

Project notes for AI coding agents working in this repo.

## Purpose
Pet project by the repo owner to grow full-stack skills. The owner writes the core domain logic themselves. When asked for help, prefer explaining and reviewing over writing whole features, unless explicitly asked to implement.

## Conventions
- TypeScript strict everywhere. No `any`.
- Validate every external input (body, query, params) with Zod via `parse()` from `apps/api/src/lib/http.ts`.
- Input schemas and API types live in `packages/shared`. Add them there first, then use on both sides.
- API module layout: `modules/<name>/routes.ts` (HTTP only) + `service.ts` (logic + DB).
- Throw `HttpError(status, message)` for expected errors. Never leak internals in 500s.
- Auth: `requireUser(req)` / `requireRole(req, "admin")`. Ownership checks in services.
- DB changes: edit `apps/api/src/db/schema.ts` → `pnpm db:generate` → commit the SQL migration.
- Every new endpoint gets integration tests in `apps/api/test` (happy path, 400, 401/403, 404).
- Web: server state via TanStack Query, filters in URL search params, accessible forms (labels, `role="alert"` for errors).

## Commands
- `pnpm dev`, `pnpm test`, `pnpm e2e`, `pnpm typecheck`
- `pnpm db:generate`, `pnpm db:migrate`, `pnpm db:seed`
