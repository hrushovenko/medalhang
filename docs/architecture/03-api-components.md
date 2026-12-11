# 3. API components (C4, level 3)

**What it shows:** what the `apps/api` container (NestJS on Express) is made of and in which order the parts handle a request.

**Why:** when we add a new module (for example, `season`), this diagram shows where to plug it in and which rules it has to follow. Why NestJS: [ADR 0002](../decisions/0002-migrate-api-to-nestjs.md).

## Request pipeline

```mermaid
flowchart TB
    req(["HTTP request"])

    subgraph api["apps/api"]
        subgraph express["Express middleware (configureApp, every request)"]
            rid["<b>lib/request-id.ts</b><br/>req.id + x-request-id"]
            cookie["cookie-parser, CORS"]
            pino["nestjs-pino<br/>req.log with reqId"]
        end

        subgraph nest["Nest, per route"]
            guards["<b>Guards</b> (modules/auth/auth.guard.ts)<br/>AuthGuard: cookie → req.user or 401<br/>RolesGuard + @Roles: 403"]
            pipes["<b>ZodValidationPipe</b><br/>@Body / @Query / @Param → 400"]
            ctrl["<b>*.controller.ts</b><br/>HTTP only: status, cookies"]
            svc["<b>*.service.ts</b><br/>@Injectable: logic + DB"]
        end

        filter["<b>AllExceptionsFilter</b><br/>HttpError / 4xx → {error, details}<br/>anything else → 500 + requestId"]
    end

    shared["@medalhang/shared<br/>Zod schemas"]
    pg[("PostgreSQL")]

    req --> rid --> cookie --> pino --> guards --> pipes --> ctrl --> svc --> pg
    guards --> pg
    pipes --> shared
    guards & pipes & svc -. "throw" .-> filter
```

## Modules and dependency injection

```mermaid
flowchart TB
    server["<b>server.ts</b><br/>env, pg pool, listen,<br/>graceful shutdown"]
    create["<b>create-app.ts</b><br/>createApp() + configureApp()<br/>(configureApp also used by tests)"]
    app["<b>AppModule.forRoot({ db, logger })</b>"]

    logger["LoggerModule<br/>nestjs-pino"]
    dbm["<b>DbModule</b> (global)<br/>DB token → Drizzle instance"]
    authm["<b>AuthModule</b><br/>AuthController, AuthService,<br/>AuthGuard, RolesGuard"]
    racesm["<b>RacesModule</b><br/>RacesController, RaceService"]
    seasonm["<b>SeasonModule</b><br/>/api/me/season CRUD"]
    health["HealthController<br/>GET /api/health"]
    results["ResultsModule<br/>(planned)"]:::planned

    server --> create --> app
    app --> logger & dbm & authm & racesm & seasonm & health
    app -.-> results
    racesm & seasonm -- "imports (guards)" --> authm
    authm & racesm & seasonm -. "@Inject(DB)" .-> dbm

    classDef planned stroke-dasharray: 5 5
```

## Notes

- **Order is fixed by the framework.** Express middleware runs first for every request, unknown routes included (that is why every response carries `x-request-id`). Then Nest runs, for the matched route: guards → pipes → controller → service. So a guest gets 401 and a regular user 403 before their body is even validated.
- **`AppModule.forRoot({ db, logger })` + `configureApp()`.** The server and the tests build the same application, only with a different database: `DbModule` holds the Drizzle instance under the `DB` token, and services ask for it with `@Inject(DB)`. Before Nest this was `buildApp({ db })` passing `db` by hand; now the DI container does the wiring.
- **Controller vs service.** Controllers know about HTTP (status codes, cookies, validation pipes); services know about business rules and the DB. Services are plain classes: when a worker or a CLI appears, they call services directly without HTTP, as `seed.ts` already does with `new RaceService(db)`.
- **Ownership lives in the query.** `SeasonService` scopes every SELECT, UPDATE and DELETE with `WHERE id = ? AND user_id = ?`; zero rows means 404. Another user's entry is "not found", not "forbidden", so ids can't be probed.
- **Authorization is declared, not called.** `@UseGuards(AuthGuard, RolesGuard)` and `@Roles("admin")` sit on the route, so the protection is visible in the signature. Ownership ("is this my entry?") is still checked in services.
- **A single exception filter.** Services throw `HttpError(404, ...)` instead of building the response themselves. Unexpected errors become a generic 500 with a `requestId`, so internal details don't leak, but the error is easy to find in the logs.
- **What will change next:** `@Roles("admin")` should eventually become capability checks (`race:create`, `club:view-athletes`), because coaches will appear whose rights are limited to their own club.
