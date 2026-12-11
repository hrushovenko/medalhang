# 2. Containers (C4, level 2)

**What it shows:** the separately running parts of the system and how they communicate. A "container" in C4 does not mean Docker. It is anything that runs as a separate process or a separate store: an SPA in the browser, a Node server, a database.

**Why:** this is the main diagram for conversations about deployment, scaling and security. Every arrow between containers is a network call, which means a place where something can be slow or fail.

## Today

```mermaid
flowchart LR
    user["👟 Runner / Admin<br/>(browser)"]

    subgraph mh["MedalHang"]
        direction LR
        web["<b>Web SPA</b><br/>React 19 + Vite<br/>TanStack Query, React Router<br/><code>apps/web</code>"]
        api["<b>API</b><br/>Node 22 + NestJS 11 (Express)<br/>Zod, Drizzle ORM<br/><code>apps/api</code>"]
        db[("<b>PostgreSQL 16</b><br/>users, sessions,<br/>races, race_distances")]
        shared["<b>@medalhang/shared</b><br/>Zod schemas and types<br/><code>packages/shared</code>"]
    end

    user -- "HTTPS" --> web
    web -- "fetch /api/*<br/>JSON + cookie mh_session" --> api
    api -- "SQL (pg pool)" --> db
    shared -. "types (compile time)" .-> web
    shared -. "validation (runtime)" .-> api
```

### How it works in development

```mermaid
flowchart LR
    browser["Browser<br/>localhost:5173"]
    vite["Vite dev server<br/>:5173"]
    api["NestJS API<br/>:3000"]
    pg[("Postgres in Docker<br/>:5432<br/>medalhang + medalhang_test")]

    browser --> vite
    vite -- "proxy /api → :3000" --> api
    api --> pg
```

Vite proxies `/api` to the API, so for the browser everything lives on one origin. That is why the cookie works without a complicated CORS setup. In production the same idea comes from either a shared domain or a reverse proxy.

## Target

```mermaid
flowchart LR
    user["👟 Runner / Coach / Admin"]

    subgraph mh["MedalHang"]
        direction LR
        web["<b>Web SPA</b><br/>React"]
        api["<b>API</b><br/>NestJS"]
        worker["<b>Worker</b><br/>background jobs:<br/>photo resizing, reminders,<br/>scrapers<br/>(planned)"]:::planned
        db[("<b>PostgreSQL</b><br/>application data<br/>+ job queue (pg-boss)")]
    end

    cdn["CDN<br/>(planned)"]:::planned
    s3[("Object storage<br/>S3 / R2<br/>(planned)")]:::planned
    bq[("BigQuery<br/>(planned)")]:::planned
    ext["Email, LLM,<br/>organiser websites<br/>(planned)"]:::planned

    user --> cdn
    cdn --> web
    cdn -- "photos/videos" --> s3
    web -- "JSON /api/*" --> api
    web -- "PUT file via<br/>presigned URL" --> s3
    api --> db
    api -- "issues presigned URL" --> s3
    worker -- "takes jobs" --> db
    worker -- "reads original,<br/>writes thumbnails" --> s3
    worker --> ext
    db -- "daily event export" --> bq

    classDef planned stroke-dasharray: 5 5
```

## Key decisions and alternatives

| Decision | Why | Alternative and why not now |
|---|---|---|
| **SPA + separate API** | A clear contract over HTTP; easy to add a mobile app later | Next.js (SSR): better SEO for public profiles, but more "magic" and harder to learn on separated layers |
| **Monorepo with `shared`** | One Zod schema validates the request on the server and gives the client its types: fewer mismatches | OpenAPI + client generation: more standard for public APIs, but more tooling |
| **Separate Worker** | Photo resizing or mail-outs must not block an HTTP request; the worker scales separately | Do everything in the API: simpler, but one slow resize slows down every user |
| **Queue in Postgres (pg-boss)** | No new service; the job and the data share one transaction | Redis + BullMQ: faster at large volumes, but one more service to deploy and monitor |
| **Direct upload to S3 (presigned URL)** | Large videos don't pass through our Node server | Through the API with Multer (`FileInterceptor`, as in the ROADMAP): simpler to start with photos, but not for videos |
