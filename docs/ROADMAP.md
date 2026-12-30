# Roadmap

✅ = done in the scaffold. Everything else is yours to build.

## Phase 0: Scaffold ✅
- ✅ Monorepo, Postgres, migrations, seed
- ✅ Auth: register, login, logout, me (sessions in httpOnly cookie)
- ✅ Races: list with filters (text, city, dates, distance range), pagination, detail
- ✅ Until races are imported, any logged-in runner adds races; whoever added a race (or an admin) edits it: name, city, date, website, description, distances. A distance in someone's season can be renamed but not removed. Trade-off: the shared catalogue has no moderation yet
- ✅ Integration tests, e2e, CI
- ✅ API on NestJS (Express): modules, DI, guards, pipes ([ADR 0002](decisions/0002-migrate-api-to-nestjs.md))

## Phase 1: Season planner (week 1–2)
Goal: a runner adds races to their season and sees it on a timeline.

**DB**
- ✅ `season_entries`: `id, user_id, race_id, race_distance_id, priority (A|B|C), target_time_sec, status (planned|registered|done|dns), visibility (public|friends|private, default private), created_at` (`race_id` and `race_distance_id` form one composite foreign key, so they can't disagree, see [04-database](architecture/04-database.md))
- ✅ Unique: one distance per race per user (DB constraint)

**API**
- ✅ `GET /api/me/season?year=2027`
- ✅ `POST /api/me/season` · `PATCH /api/me/season/:id` · `DELETE /api/me/season/:id`
- ✅ Only the owner can see or change an entry: someone else's entry is a 404 (not 403, so ids can't be probed), tested

**Web**
- ✅ "Add to my season" on the race page (choose distance, priority, target time)
- ✅ `/season`: timeline by months (year in the URL), A races highlighted; change an entry (priority, status, target time) or remove it; "+ Add a race" opens the race list for that year
- ✅ The race list and the race page mark races already in the season and the distance chosen
- ✅ Warnings: "two A races less than 4 weeks apart", "marathon after marathon in 3 weeks"
- ✅ Target pace calculator: target time → pace per km + splits (pure function, unit-tested)

**Interview angle:** data modelling, ownership checks, pure domain logic with tests.

## Phase 2: Medal wall (week 3–4)
Goal: after the race, add a result and a medal photo; public profile.

**DB**
- `results`: `id, season_entry_id, finish_time_sec, place, medal_photo_key, finish_photo_key, notes, created_at`
- PB = best `finish_time_sec` per distance per user (compute, don't store, then measure if caching is needed)

**API**
- Photo upload: `FileInterceptor` (Multer, built into `@nestjs/platform-express`) → resize with `sharp` → store (local disk in dev, S3/R2 in prod)
- Do resizing in a background job (simple Postgres-backed queue or pg-boss): upload returns fast
- `GET /api/users/:handle`: public profile, medals, PBs, stats

**Web**
- Medal wall: grid of medals, PBs per distance, year stats
- Race map: countries and cities where the user has finished races (from results + race location), with counts per country; shown on the profile
- Share image: `GET /api/users/:handle/og.png` generated on the server (satori or @vercel/og)
- Instagram card: a story-sized image (1080×1920) for one result: medal photo, race, distance, finish time, PB badge, MedalHang logo and profile link (so every share also advertises the app). Same server-side generator as the share image; "Share to Instagram" button on the result

**A/B test:** two share-image designs. Assign variant per user (deterministic hash of user id), log `share_image_viewed` / `share_clicked` events into an `events` table, compare share rate. Write up the result in the README.

**Interview angle:** file uploads, background jobs, image processing, experiment design.

## Phase 3: Social (week 5–6)
- `follows (follower_id, followee_id)`, `clubs`, `club_members (role: member|coach|admin)`
- Race page: "N people you follow are running this"
- Feed: friend planned a race, got a medal, set a PB. Start with fan-out on read, measure, write down the trade-off vs fan-out on write
- Visibility enforced in queries, with tests for every level
- Coach view: season of all athletes in the club

### User-created events
Goal: any user can create their own event next to the official races and see who is joining.
Examples: a New Year run on January 1 in several cities, an offline group training, a self-organized 10 km run in Irpin.
- Create an event: title, date and time, place, distance (optional), description
- Invite people or let anyone join; everyone sees the list of participants
- Shown next to official races (race list, season, feed)
- To think about later (not decided yet):
  - Visibility: everyone, friends only, or club only?
  - Offline only, or online/virtual runs too?
  - One event in several cities, or one event per city?

## Phase 4: Data and AI (week 7+)
- Scrapers for race organizer sites (cron), dedupe races from several sources
- LLM extraction: race page HTML → JSON (date, distances, price) validated by a Zod schema
- Registration-opens / price-goes-up reminders (email or web push), idempotent jobs
- AI race-day plan: course GPX + target time + weather → pacing by km (streamed via SSE)

### Season-planner agent
Goal: a runner states a goal ("a spring half marathon under 1:40") and an agent proposes a season plan.
- The agent decides which tool to call next: search races, read the runner's season, write to the plan
- It checks for clashes with races already in the season and counts the weeks left until race day
- The plan and its state live in Postgres, so it carries over between conversations
- Coach as a second participant: the agent drafts the plan, the coach approves or edits it, the agent returns the final version to the runner (needs the coach role from Phase 3)

**Interview angle:** agent with tool calling, persistent state, several participants in one case.

## Engineering backlog (pick up any time)
- ✅ ESLint + Prettier, checked in CI
- Pre-commit hook for lint and format
- ✅ Rate limiting on auth endpoints (`@nestjs/throttler`)
- ✅ Request logging with request id · error tracking (Sentry)
- Deploy: API + Postgres on Fly.io/Railway/Render, web on Vercel/Netlify or served by the API
- Accessibility: axe checks inside Playwright (`@axe-core/playwright`)
- Lighthouse budget in CI
