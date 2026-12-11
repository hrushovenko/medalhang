# ADR 0002: Move the API from Fastify to NestJS (Express)

- **Status:** accepted
- **Date:** 2026-12-10

## Context

`apps/api` is written in Fastify: about 400 lines of logic (the `auth` and `races` modules, the auth plugin, request ids) and three integration test files. The architecture is already "Nest-like": `routes.ts` (HTTP only) + `service.ts` (logic), and service factories receive `db` as a parameter, which is hand-rolled dependency injection.

The project's goal is growing as a full-stack developer and finding a job. NestJS shows up often in Node backend job postings, and interviews ask about its concepts: the DI container, modules, guards, pipes, interceptors, exception filters. These need hands-on experience, and a small API is just the right size to migrate completely and see what the framework does for you.

## Decision

1. Rewrite `apps/api` on **NestJS with the Express adapter** (Nest's default and the most common setup in job postings).
2. **Change nothing else:** Postgres, Drizzle and migrations, `@medalhang/shared` (Zod), the frontend, the response format (`{ error, details }`, `requestId` in 500s). One change at a time.
3. **Validation stays on Zod**, through our own `ZodValidationPipe` using the schemas from `shared`.
4. **SWC compiler** for dev, build and Vitest (`nest start -b swc`, `unplugin-swc`). esbuild (`tsx`, `tsup`, Vitest's default) doesn't emit decorator metadata, and without it Nest's DI silently injects `undefined`.
5. **Tests don't change.** `test/helpers.ts` gets an `inject()` wrapper over supertest with the same response shape, so the `*.test.ts` files stay byte-for-byte identical and become the specification for the migration.

### Request path: before and after

```mermaid
flowchart LR
    subgraph before["Fastify (today)"]
        direction TB
        b1["genReqId<br/>lib/request-id.ts"] --> b2["@fastify/cookie, cors"]
        b2 --> b3["preHandler<br/>plugins/auth.ts → req.user"]
        b3 --> b4["routes.ts<br/>requireUser + parse()"]
        b4 --> b5["service.ts"]
        b4 -. "throw" .-> b6["setErrorHandler"]
    end

    subgraph after["NestJS (target)"]
        direction TB
        a1["nestjs-pino<br/>genReqId + req.log"] --> a2["Middleware<br/>cookie-parser, session → req.user"]
        a2 --> a3["Guards<br/>AuthGuard, RolesGuard"]
        a3 --> a4["Pipes<br/>ZodValidationPipe"]
        a4 --> a5["Controller<br/>@Get, @Post"]
        a5 --> a6["Service<br/>@Injectable"]
        a5 -. "throw" .-> a7["ExceptionFilter"]
    end

    before ~~~ after
```

What Fastify does by hand in every route (`requireUser(req)`, `parse(schema, body)`) becomes separate layers in Nest, declared with decorators: `@UseGuards(AuthGuard)`, `@Roles("admin")`, `@Body(new ZodValidationPipe(schema))`. The framework fixes the order of the layers: middleware → guards → interceptors → pipes → handler → filters.

### Modules and DI

```mermaid
flowchart TB
    app["<b>AppModule</b>"]
    logger["LoggerModule<br/>nestjs-pino"]
    dbm["<b>DbModule</b><br/>DB provider (token)"]
    authm["<b>AuthModule</b>"]
    racesm["<b>RacesModule</b>"]

    authc["AuthController"] --> auths["AuthService"]
    guards["AuthGuard, RolesGuard,<br/>@CurrentUser"]
    racesc["RacesController"] --> racess["RaceService"]

    app --> logger & dbm & authm & racesm
    authm --- authc & guards
    racesm --- racesc
    auths -. "@Inject(DB)" .-> dbm
    racess -. "@Inject(DB)" .-> dbm
    racesm -. "imports guards" .-> authm
```

Today `buildApp({ db })` passes `db` into `createRaceService(db)` by hand. In Nest the container does the same: `DbModule` registers a provider under the `DB` token, and services ask for it with `@Inject(DB)`. In tests the provider is swapped for the test database with `overrideProvider(DB)`. Same idea, only the framework does the wiring.

### Tests as proof of correctness

```mermaid
flowchart LR
    tests["auth.test.ts<br/>races.test.ts<br/>request-id.test.ts<br/><i>unchanged</i>"]
    shim["helpers.ts<br/>inject() over supertest"]
    nest["Nest app<br/>Test.createTestingModule<br/>+ overrideProvider(DB)"]
    db[("medalhang_test")]
    ti["test-integrity.mjs<br/>0 test changes"]

    tests --> shim --> nest --> db
    ti -. "checks" .-> tests
```

If both the code and the tests are rewritten at once, a green run proves nothing: the tests may have "adapted". So only the adapter between the test and the application changes. Moving to idiomatic supertest is a separate follow-up step.

### Migration steps

```mermaid
flowchart LR
    s1["<b>1. Skeleton</b><br/>Nest, SWC, DbModule,<br/>filter, pino, inject()"]
    s2["<b>2. Auth</b><br/>middleware, guards,<br/>@CurrentUser"]
    s3["<b>3. Races</b><br/>ZodValidationPipe,<br/>controller, service"]
    s4["<b>4. Cleanup</b><br/>no Fastify, scripts,<br/>e2e, CI"]
    s5["<b>5. Docs</b><br/>CLAUDE.md, README,<br/>diagram 03"]

    s1 -- "request-id.test ✅" --> s2
    s2 -- "auth.test ✅" --> s3
    s3 -- "races.test ✅" --> s4
    s4 -- "typecheck, test,<br/>e2e, build ✅" --> s5
```

One branch, `feat/nestjs`, one commit per step, and after each step `verify` with the independent reviewer. A single PR at the end, once everything is green.

## Alternatives

| Option | Pros | Cons |
|---|---|---|
| **Nest + Express** (chosen) | The most common setup in job postings; Express experience "included"; large middleware ecosystem | Slower than Fastify (not noticeable in a pet project) |
| Keep Fastify | Zero work; fast and lightweight | Less common in job postings; Nest concepts stay theoretical |
| Nest + Fastify adapter | Fastify's speed, part of our code stays familiar | Unusual setup: some Express middleware and examples don't work |
| Nest + Prisma + Jest in one go | Even closer to a "typical job posting" | Three changes at once: unclear what broke what; tests would have to be rewritten and would stop being proof |
| Validation with `class-validator` + DTOs | The canonical Nest approach that people expect to see | Duplicates the Zod schemas already shared with the frontend |

## Consequences

- **Pros:** DI, guards, pipes and filters on real code; a structure familiar to anyone who knows Nest; authorization declared with decorators instead of calls in every route.
- **Cons:** more code and ceremony per endpoint; a new dependency on SWC in dev, build and tests; decorators and `reflect-metadata` are "magic" you have to understand to debug.
- **What has to be updated:** the conventions in `CLAUDE.md` (`requireUser` → guards, `routes.ts` → controllers), the reviewer checklist in `.claude/skills/verify/references/review-checklist.md` and the [03-api-components.md](../architecture/03-api-components.md) diagram, per [ADR 0001](0001-diagrams-as-code-mermaid.md).
- **Possible future ADRs:** `class-validator` on one endpoint for comparison; Prisma instead of Drizzle; Jest instead of Vitest. Each separately, and only after this migration.

## Implementation notes (2026-12-11)

The decision above was implemented as written. Four details turned out differently from the plan; the text above is kept as it was decided.

- **`inject()` uses light-my-request, not supertest.** Fastify's `inject()` is built on light-my-request, which drives any Node request listener, including the Express app under Nest. The tests get exactly the response object they were written against (`statusCode`, `json()`, `cookies`), with no hand-written imitation. The three test files are byte-for-byte unchanged: 21/21 green before and after.
- **The session is resolved in `AuthGuard`, not in a middleware.** A middleware would query the sessions table on every request, public ones included; the guard does it only on routes that need a user. Guards still run before pipes, so 401/403 come before 400, as before.
- **The test DB comes in through `AppModule.forRoot({ db })`**, not `overrideProvider(DB)`: the same entry point the server uses, and nothing to override.
- **Build and dev use tsup with the `unplugin-swc` esbuild plugin**, not `nest start -b swc`: the API is an ESM package that bundles `@medalhang/shared` from TypeScript source, which tsup already handled. `pnpm dev` runs `tsup --watch` and restarts the built server.
- **Found on the way:** pino-http logs all request headers by default, so session cookies are redacted (`app.module.ts`, with a test); Express sends `x-powered-by`, which is disabled. The independent review found that Nest's default body parsers accept form-encoded bodies, which Fastify didn't: that opens login CSRF from a cross-site form, so the API parses JSON only (`NEST_APP_OPTIONS`, with a test).
