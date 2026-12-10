# 3. API components (C4, level 3)

**What it shows:** what the `apps/api` container is made of and in which order the parts handle a request.

**Why:** when we add a new module (for example, `season`), this diagram shows where to plug it in and which rules it has to follow.

```mermaid
flowchart TB
    req(["HTTP request"])

    subgraph api["apps/api"]
        server["<b>server.ts</b><br/>reads env, creates the pool,<br/>calls listen, graceful shutdown"]
        factory["<b>app.ts · buildApp()</b><br/>application factory<br/>(same code in tests)"]

        subgraph plugins["Plugins and hooks (on every request)"]
            rid["<b>lib/request-id.ts</b><br/>req.id + x-request-id"]
            cookie["@fastify/cookie<br/>@fastify/cors"]
            auth["<b>plugins/auth.ts</b><br/>preHandler: cookie → request.user"]
        end

        subgraph modules["Modules: routes.ts (HTTP) + service.ts (logic + DB)"]
            authMod["<b>modules/auth</b><br/>register, login, logout, me"]
            racesMod["<b>modules/races</b><br/>list, getBySlug, create"]
            seasonMod["modules/season<br/>(planned)"]:::planned
            resultsMod["modules/results<br/>(planned)"]:::planned
            socialMod["modules/social<br/>(planned)"]:::planned
        end

        http["<b>lib/http.ts</b><br/>parse(zodSchema, input)<br/>HttpError"]
        errors["<b>Error handler</b><br/>HttpError → {error, details}<br/>anything else → 500 + requestId"]
        dbc["<b>db/client.ts</b> + <b>db/schema.ts</b><br/>Drizzle"]
    end

    shared["@medalhang/shared<br/>Zod schemas"]
    pg[("PostgreSQL")]

    req --> rid --> cookie --> auth --> modules
    server --> factory
    factory -. "registers" .-> plugins
    factory -. "registers" .-> modules
    modules --> http
    http --> shared
    modules --> dbc --> pg
    auth --> dbc
    modules -. "throw HttpError" .-> errors

    classDef planned stroke-dasharray: 5 5
```

## Notes

- **The `buildApp({ db, webOrigin })` factory.** The server and the tests build the same application, only with a different database. This is **dependency injection** without a framework: the dependency (`db`) is passed as a parameter instead of being imported globally. That is why the integration tests exercise the real code through `app.inject()` without opening a port.
- **`routes.ts` vs `service.ts`.** Routes know about HTTP (status codes, cookies, parsing); services know about business rules and the DB. When a worker or a CLI appears, they will call services directly, without HTTP.
- **Validation at the boundary.** Every input goes through `parse()` with a schema from `shared`. After that, the code can trust the types.
- **A single error handler.** Services throw `HttpError(404, ...)` instead of building the response themselves. Unexpected errors become a generic 500 with a `requestId`, so internal details don't leak, but the error is easy to find in the logs.
- **What will change next:** `requireRole(req, "admin")` should eventually be replaced with capability checks (`race:create`, `club:view-athletes`), because coaches will appear whose rights are limited to their own club.
