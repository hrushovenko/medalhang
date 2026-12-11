# Review checklist

Go through the sections that the diff touches. For each problem, record `file:line`, what is wrong, and a concrete failure scenario. A finding without a scenario is an opinion, so either find the scenario or drop it.

## 1. Correctness (always)
- Does the code do what was asked? Re-read the request and compare it with the diff, not with your memory of what you meant to write.
- Edge cases: empty input, null/undefined, zero, a single item, the maximum (pagination limits), duplicates, unicode, time zones and year boundaries (dates are `YYYY-MM-DD` strings, and `new Date()` gives UTC).
- Error paths: what happens when the DB call fails halfway? Writes to several tables need `db.transaction`.
- Concurrency: check-then-insert without a unique constraint or a transaction can race.
- Off-by-one errors in loops, slices, ranges and date math.

## 2. Project conventions (CLAUDE.md)
- **Input validation:** every `@Body()`, `@Query()` and `@Param()` goes through `new ZodValidationPipe(schema)` (`src/common/zod-validation.pipe.ts`); code outside controllers uses `parse()`. A controller parameter without a pipe is unvalidated input. Schemas live in `packages/shared`, never inline in controllers (route params may use a local `z.object`).
- **Layering:** `*.controller.ts` is HTTP only (validate → call service → status code, cookies). Logic and DB access live in the `@Injectable` `*.service.ts`, which gets the DB via `@Inject(DB)`. A controller that touches `db` directly is a finding. A new module is registered in `AppModule`; a module using the auth guards imports `AuthModule`.
- **Errors:** expected failures throw `HttpError(status, message)`. No internals in messages (SQL, stack traces, the existence of other users' data).
- **Auth:** `@UseGuards(AuthGuard)` on routes that need a user, `@UseGuards(AuthGuard, RolesGuard)` + `@Roles(...)` for roles (order matters: AuthGuard first). `@CurrentUser()` only behind AuthGuard. A POST without `@HttpCode` answers 201, so check every non-create POST sets its code. **Ownership is checked in the service:** query by `id AND user_id`, or load the row and compare. A missing ownership check is a security bug, not a nit.
- **Types:** no `any`, no `as` casts that hide a real mismatch, no non-null `!` without a reason the reader can see. `noUncheckedIndexedAccess` is on, so `arr[0]` is `T | undefined`. Handle it.
- **DB changes:** a `schema.ts` change comes with a generated migration in `apps/api/drizzle/` (`pnpm db:generate`). A hand-edited old migration is a finding.
- **Tests for endpoints:** each new endpoint has integration tests covering happy path, 400, 401/403 and 404. A new table is added to the `TRUNCATE` in `apps/api/test/helpers.ts` `reset()`.
- **Logging:** use `req.log` (or an injected `PinoLogger`), not `console`, so the `reqId` is kept. Nothing secret in log fields (cookies are redacted in `app.module.ts`; extend `redact` for new secrets).
- **Web:** server state through TanStack Query (no `useEffect` + `fetch`). Filters live in URL search params. Forms have `<label>`s and `role="alert"` errors. Colors come only from CSS variables, and each new variable has a value in **both** `:root` and `:root[data-theme="dark"]`.

## 3. Security
- SQL: Drizzle query builder or the `sql` tagged template with interpolated values. Never string concatenation. Identifiers can't be parameters, so allowlist them.
- Untrusted input that reaches logs, headers, file paths, redirects or HTML (`dangerouslySetInnerHTML`).
- Authorization on every new route, including GET. Could user A read or change user B's data by changing an id?
- Secrets: nothing hard-coded. New config goes through `env.ts` (validated) and `.env.example`.
- Cookies stay `httpOnly` and `sameSite`, with `secure` in production.
- Request bodies stay JSON only (`NEST_APP_OPTIONS` + `useBodyParser("json")` in `create-app.ts`). A form-encoded or text body parser makes cookie-authenticated POSTs reachable from a cross-site HTML form without a CORS preflight (CSRF).

## 4. Tests (beyond the integrity script)
- New behaviour has a test that would **fail without the change** (mentally revert the fix: does a test go red?).
- Tests assert outcomes (status, body, DB state), not implementation details.
- No reliance on test order or leftover data. Each test sets up what it needs.
- e2e waits for conditions (`expect(...).toBeVisible()`), never fixed sleeps.

## 5. Design and maintainability
- The simplest thing that works. No speculative abstraction, no unused parameters or exports, no dead code, no leftover debug output.
- Names say what things are. Comments explain *why*, not *what*.
- Reuse what exists (`ZodValidationPipe`, `parse`, `HttpError`, the auth guards, `setupTestApp`, `loginAs`, `slugify`, `api.ts` `request`) instead of writing near-duplicates.
- Performance: N+1 queries (a query inside a loop over rows), missing indexes on new filter or join columns, unbounded result sets without a limit.

## 6. Docs and config
- A new command, env var, port or architectural piece updates `README.md` / `CLAUDE.md` / `.env.example`.
- A new dependency is justified (not covered by something already installed) and in the right section (`dependencies` vs `devDependencies`).
- `pnpm-lock.yaml` changes only when `package.json` dependencies changed.
