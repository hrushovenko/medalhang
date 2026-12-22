# 5. Key flows (sequence diagrams)

**What it shows:** who calls whom, and in which order, during a specific scenario. Time flows from top to bottom.

**Why:** structural diagrams (containers, ER) don't show behaviour. A sequence diagram answers questions like "what happens if the password is wrong?" or "where could this be slow?".

## Login

```mermaid
sequenceDiagram
    autonumber
    actor U as Runner
    participant W as Web SPA<br/>(LoginPage, auth.tsx)
    participant A as API<br/>(auth.controller.ts)
    participant S as AuthService<br/>(auth.service.ts)
    participant DB as PostgreSQL

    U->>W: enters email and password
    W->>A: POST /api/auth/login {email, password}
    A->>A: AuthThrottleGuard
    alt too many attempts
        A-->>W: 429 + Retry-After
    end
    A->>A: ZodValidationPipe(loginSchema)
    alt invalid JSON / fields
        A-->>W: 400 {error, details}
        W-->>U: errors next to the fields
    end
    A->>S: login(input)
    S->>DB: SELECT * FROM users WHERE email = ?
    DB-->>S: user or nothing
    S->>S: bcrypt.compare(password, hash)<br/>(a dummy hash if there is no such user)
    alt no such user or wrong password
        S-->>A: throw HttpError(401)
        A-->>W: 401 "Invalid email or password"
        Note over A,W: the same error and the same work for both cases,<br/>so existing emails can't be enumerated
    else all good
        S->>DB: INSERT INTO sessions (id, user_id, expires_at)
        S-->>A: {user, session}
        A-->>W: 200 user + Set-Cookie: mh_session (httpOnly, SameSite=Lax)
        W->>W: TanStack Query: update the "me" cache
        W-->>U: goes to the races page
    end
```

## Any request with a session (creating a race as the example)

```mermaid
sequenceDiagram
    autonumber
    participant W as Web SPA
    participant M as Express middleware<br/>(request-id, cookies, pino)
    participant G as Guards<br/>(AuthGuard, RolesGuard)
    participant P as ZodValidationPipe
    participant R as races.controller.ts
    participant S as RaceService
    participant DB as PostgreSQL
    participant E as AllExceptionsFilter

    W->>M: POST /api/races + Cookie: mh_session=…
    M->>M: req.id = x-request-id or UUID, parse cookies
    M->>G: route matched: @UseGuards(AuthGuard)
    G->>DB: SELECT users JOIN sessions WHERE id = cookie AND expires_at > now()
    DB-->>G: user or nothing
    alt no session
        G-->>E: HttpError 401
        E-->>W: 401 {error} + x-request-id
    end
    G->>P: req.user = user
    P->>P: createRaceSchema.safeParse(body)
    alt invalid body
        P-->>E: HttpError 400 + field errors
        E-->>W: 400 {error, details}
    end
    P->>R: create(input, @CurrentUser() user)
    R->>S: create(input, user.id)
    S->>DB: INSERT races + race_distances (transaction)
    alt unexpected error (DB down, etc.)
        S-->>E: Error
        E->>E: req.log.error(err) with reqId
        E-->>W: 500 {error: "Internal server error", requestId}
    else
        S-->>R: Race (type from shared)
        R-->>W: 201 Race
    end
```

Note: **the session is checked on every request to a guarded route** with one indexed query; public routes (the race list) skip it. That is the price of being able to revoke a session instantly (see the decision in [04-database.md](04-database.md)).

## (Planned) Add a medal with a photo

How uploads will work after phase 2, if we choose presigned URLs and a worker.

```mermaid
sequenceDiagram
    autonumber
    actor U as Runner
    participant W as Web SPA
    participant A as API
    participant DB as PostgreSQL
    participant S3 as Object storage
    participant K as Worker

    U->>W: picks a medal photo
    W->>A: POST /api/results/:id/media {kind: "medal", mimeType}
    A->>DB: INSERT media (status = uploading)
    A->>S3: generate a presigned PUT URL (valid 5 min)
    A-->>W: {mediaId, uploadUrl}
    W->>S3: PUT the file directly (not through our server)
    W->>A: POST /api/media/:id/complete
    A->>DB: UPDATE media SET status = processing<br/>+ create a "resize" job (one transaction)
    A-->>W: 202 Accepted
    K->>DB: take the job (pg-boss)
    K->>S3: read the original
    K->>K: sharp: 400px and 1200px thumbnails, strip EXIF/GPS
    K->>S3: write the thumbnails
    K->>DB: UPDATE media SET status = ready
    W->>A: GET /api/results/:id (TanStack Query refetch)
    A-->>W: medal with thumbnail URLs
```

Why the worker strips EXIF: phone photo metadata often contains GPS coordinates, for example a home address. For a social network this is a privacy issue.

## (Planned) "Which friends are running this race"

```mermaid
sequenceDiagram
    autonumber
    participant W as Web SPA (race page)
    participant A as API
    participant DB as PostgreSQL

    W->>A: GET /api/races/:slug/friends
    A->>DB: season_entries for this race's distances<br/>WHERE user_id IN (my follows ∪ my clubmates)<br/>AND visibility allows me to see them
    DB-->>A: list of people + distance + status
    A-->>W: [{displayName, distance, status}]
    W-->>W: "3 people from Team 404 are running the marathon"
```
