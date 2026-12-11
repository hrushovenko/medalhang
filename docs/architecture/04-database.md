# 4. Database (ER diagram)

**What it shows:** the PostgreSQL tables, their key columns and the relationships between them.

**How to read the relationships ("crow's foot" notation):**

| Symbol | Meaning |
|---|---|
| `\|\|--o{` | one to many (zero or more): a race can have 0..N distances |
| `\|\|--\|{` | one to many (at least one) |
| `\|o--o\|` | zero or one to zero or one |
| `}o--o{` | many to many (in Postgres always through a join table) |

`PK` means primary key, `FK` foreign key, `UK` unique value.

The source of truth for the schema remains `apps/api/src/db/schema.ts`. The diagram only explains it.

## Today (migrations `0000_init`, `0001_season_entries`)

```mermaid
erDiagram
    users ||--o{ sessions : "has"
    users |o--o{ races : "created (created_by)"
    races ||--|{ race_distances : "has distances"
    users ||--o{ season_entries : "plans"
    race_distances ||--o{ season_entries : "planned as"

    users {
        uuid id PK
        text email UK
        text password_hash "bcrypt"
        text display_name
        role role "user | admin"
        timestamptz created_at
    }
    sessions {
        text id PK "random 32 bytes (hex), stored in the cookie"
        uuid user_id FK "ON DELETE CASCADE"
        timestamptz expires_at "30 days"
    }
    races {
        uuid id PK
        text slug UK "for the URL /races/:slug"
        text name
        text city "index"
        text country "default UA"
        date start_date "index"
        text website
        text description
        uuid created_by FK "ON DELETE SET NULL"
        timestamptz created_at
    }
    race_distances {
        uuid id PK
        uuid race_id FK "ON DELETE CASCADE"
        text label "e.g. Marathon, 10K"
        int distance_m "metres, not km"
    }
    season_entries {
        uuid id PK
        uuid user_id FK "ON DELETE CASCADE"
        uuid race_distance_id FK "ON DELETE CASCADE"
        priority priority "A | B | C"
        int target_time_sec "nullable, CHECK > 0"
        entry_status status "planned | registered | done | dns"
        visibility visibility "public | friends | private (default)"
        timestamptz created_at
    }
```

### Why this way

- **Sessions in the DB, not JWT.** The cookie holds only a random id; logging out is just deleting a row. A JWT needs no DB lookup, but it can't be revoked before it expires. At our scale, one indexed query per user request costs nothing.
- **`distance_m` as an integer in metres.** Integers compare exactly, while a floating-point `42.195` does not. In the same way, times will be stored in seconds (`finish_time_sec`) and formatted on the client.
- **`ON DELETE`.** When a user is deleted, their sessions go too (`CASCADE`), but the races they created stay in the catalogue (`SET NULL`).
- **`season_entries` points at the distance only, not at the race too.** The race is reached through `race_distance_id`. A separate `race_id` column could disagree with the distance's race, and nothing would catch it. One source of truth, one cheap JOIN.
- **`UNIQUE (user_id, race_distance_id)` instead of a check in code.** "SELECT, then INSERT if absent" races when two requests arrive together; the constraint can't. The API inserts with `ON CONFLICT DO NOTHING` and answers 409 when no row comes back. The constraint's leading column also serves the "my season" lookup by `user_id`.
- **Enum values live in `@medalhang/shared`.** `pgEnum("priority", prioritySchema.options)` uses the same list as the Zod schema, so the DB, validation and types can't drift.
- **`date`, not `timestamptz`, for `start_date`.** A race happens "on 12 October in Kyiv", not at a specific UTC instant. Otherwise the date can shift by a day because of the time zone.

## Target (phases 1–3 of the ROADMAP + vision)

New tables are marked "(planned)" in their description. Names and columns may still change when we get to each phase.

```mermaid
erDiagram
    users ||--o{ sessions : "has"
    users |o--o{ races : "created"
    races ||--|{ race_distances : "has"

    users ||--o{ season_entries : "plans / ran"
    race_distances ||--o{ season_entries : "for distance"
    season_entries ||--o| results : "result"
    results ||--o{ media : "photos, certificates, videos"

    users ||--o{ workouts : "workouts"

    users ||--o{ follows : "follower"
    users ||--o{ follows : "followed"
    clubs ||--o{ club_members : "members"
    users ||--o{ club_members : "member of"

    users ||--o{ events : "actions (analytics)"

    users {
        uuid id PK
        text email UK
        text handle UK "(planned) for /u/:handle"
        text display_name
        role role
    }
    races {
        uuid id PK
        text slug UK
        text name
        date start_date
    }
    race_distances {
        uuid id PK
        uuid race_id FK
        int distance_m
    }
    season_entries {
        uuid id PK "phase 1: calendar"
        uuid user_id FK
        uuid race_distance_id FK
        priority priority "A | B | C"
        int target_time_sec
        entry_status status "planned | registered | done | dns"
        visibility visibility "public | friends | private"
        timestamptz created_at
    }
    results {
        uuid id PK "(planned) phase 2: medal wall"
        uuid season_entry_id FK "UK: one result per entry"
        int finish_time_sec
        int place
        text notes
        timestamptz created_at
    }
    media {
        uuid id PK "(planned) photo/video/certificate"
        uuid result_id FK
        media_kind kind "medal | certificate | finish_photo | video"
        text storage_key "key in S3/R2, not the bytes"
        text mime_type
        media_status status "uploading | processing | ready | failed"
        timestamptz created_at
    }
    workouts {
        uuid id PK "(planned) runs in the calendar"
        uuid user_id FK
        date planned_on
        int distance_m
        text kind "easy | tempo | long ..."
        boolean done
    }
    follows {
        uuid follower_id PK,FK "(planned) phase 3"
        uuid followee_id PK,FK
        timestamptz created_at
    }
    clubs {
        uuid id PK "(planned) e.g. Team 404"
        text slug UK
        text name
    }
    club_members {
        uuid club_id PK,FK "(planned)"
        uuid user_id PK,FK
        club_role role "member | coach | admin"
    }
    events {
        bigint id PK "(planned) raw events for A/B and BigQuery"
        uuid user_id FK
        text name "share_clicked, ..."
        jsonb props
        timestamptz created_at
    }
```

### Decisions worth discussing

1. **`media` as a separate table instead of `medal_photo_key`, `finish_photo_key` columns in `results`** (as the ROADMAP has it now). You want medals, certificates, badges, several photos and eventually videos. A separate table allows any number of files of different kinds plus a processing status (`processing` while the worker makes a thumbnail). Downside: one more JOIN. **Recommended: `media`.**
2. **`workouts` separate from `season_entries`.** A race is tied to a catalogue event (`race_distance_id`); an ordinary run is not. We could have one table of "calendar entries" with a nullable `race_distance_id`, but then half the columns would be empty for half the rows. Two tables are more honest, and the calendar in the UI simply merges them.
3. **We don't store PBs.** The best time per distance is computed by a query (`MIN(finish_time_sec) ... GROUP BY distance_m`). Storing it separately is worth it only once we measure that the query is slow: otherwise we'd have to maintain two copies of the truth.
4. **`visibility` per entry.** Every "show my friend's season" query must filter by `visibility` and by whether a `follows` row exists. This is the main place where something private can leak by accident, so tests for every level are mandatory.
5. **The "who from my club is running the same marathon" scenario** is built from existing tables: `club_members` (my clubmates) → `season_entries` (their plans) → `race_distances` → `races` (the same race). No new table is needed, just an index on `season_entries(race_distance_id)`.
6. **`events` in Postgres, analytics in BigQuery.** The application writes events to Postgres (simple, and in the same transaction); a daily job exports them to BigQuery. When there are many events, we can write directly to BigQuery or go through Pub/Sub.
