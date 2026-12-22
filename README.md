# 🏅 MedalHang

Plan your race season and hang your medals.

Runners find races, build a season plan (A/B/C priorities, target times), and keep an online medal wall with results and PBs. Later: friends, clubs and "who from my crew is running this race".

## Stack

| Layer | Tech |
|---|---|
| Web | React 19, Vite, React Router, TanStack Query |
| API | Node 22, NestJS 11 (Express), Zod, pino |
| DB | PostgreSQL 16, Drizzle ORM + migrations |
| Shared | `@medalhang/shared`: Zod schemas and types used by both sides |
| Tests | Vitest (API integration, real Postgres), Playwright (e2e) |
| CI | GitHub Actions: format → lint → typecheck → tests → build → e2e |

## Quick start

```bash
pnpm install
pnpm db:up                       # Postgres in Docker (creates medalhang + medalhang_test)
cp .env.example apps/api/.env
pnpm db:migrate && pnpm db:seed  # schema + demo races + admin user
pnpm dev                         # API :3000, web :5173
```

Demo admin: `admin@medalhang.local` / `admin12345`

## Scripts

| Command | What it does |
|---|---|
| `pnpm dev` | API + web in watch mode |
| `pnpm test` | Web unit tests, then API integration tests (uses `medalhang_test` DB) |
| `pnpm e2e` | Playwright tests on their own `medalhang_e2e` DB (recreated each run) and ports 3100/5174; only Postgres must be running |
| `pnpm typecheck` | TypeScript across all packages |
| `pnpm lint` | ESLint across all packages |
| `pnpm format` / `pnpm format:check` | Prettier: rewrite / only check |
| `pnpm db:generate` | Create a migration after editing `apps/api/src/db/schema.ts` |
| `pnpm db:migrate` | Apply migrations |

## Structure

```
apps/
  api/
    src/
      app.module.ts       # root module: logger, DbModule, feature modules
      create-app.ts       # global HTTP setup (used by server and tests)
      server.ts           # entry point, graceful shutdown
      env.ts              # validated config
      common/             # exception filter, Zod validation pipe
      db/                 # Drizzle schema, client, DbModule, migrate, seed
      modules/
        auth/             # register, login, logout, me; AuthGuard, RolesGuard, @CurrentUser
        races/            # list (filters + pagination), get by slug, create
    test/                 # integration tests via app.inject()
    drizzle/              # SQL migrations
  web/
    src/
      api.ts              # typed fetch client
      auth.tsx            # useMe / useLogin / useRegister / useLogout
      season.ts           # useSeason / useAddToSeason / useUpdateSeasonEntry / useDeleteSeasonEntry
      season-labels.ts    # display labels for priorities and statuses
      pages/              # Races, RaceDetail (+ Add to my season), Season, Login, Register, NewRace, EditRace
    e2e/                  # Playwright specs
packages/
  shared/                 # Zod schemas + types (single source of truth)
```

## Design decisions

- **Server-side sessions in an httpOnly cookie** instead of JWT in localStorage: logout really invalidates the session, and the token is not reachable from JS (XSS).
- **Vite proxy for `/api`** in dev: same origin, so cookies work without CORS issues.
- **Zod schemas in a shared package**: the API validates with them, the web gets the types for free.
- **Runners add and edit races** ([ADR 0003](docs/decisions/0003-runners-add-and-edit-races.md)): until races are imported, any logged-in user adds the races they need; the creator (or an admin) edits them, and a distance in someone's season can't be removed.
- **NestJS with Express** ([ADR 0002](docs/decisions/0002-migrate-api-to-nestjs.md)): modules, DI, guards for auth, pipes for validation. Tests build the real app with a test DB through the same `configureApp()`, no HTTP server needed.
- **Distances in meters as integers**: no floating point surprises (21.0975 km).
- **Filters in the URL** on the races page: shareable links, back button works.

## Roadmap

See [docs/ROADMAP.md](docs/ROADMAP.md).
