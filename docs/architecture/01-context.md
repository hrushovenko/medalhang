# 1. System context (C4, level 1)

**What it shows:** MedalHang as a single "black box", the people who use it and the external systems around it. No technologies here. You can show this diagram to anyone, even a non-programmer.

**Why:** to draw a clear line between what we build ourselves and what we take from outside. Every outgoing arrow is a dependency that can break, cost money or need access keys.

## Today

```mermaid
flowchart TB
    runner["👟 Runner<br/><i>Finds and adds races, plans a season</i>"]
    admin["🛠️ Admin<br/><i>Fixes any race in the catalogue</i>"]

    mh["<b>MedalHang</b><br/>Race catalogue, season plans, accounts"]

    runner -- "Browses, adds and edits races,<br/>plans a season" --> mh
    admin -- "Edits any race" --> mh
```

Today the system is fully self-contained: no external services, just the user's browser and our server. Until races are imported from other sites, runners add the races they need by hand; whoever added a race may edit it.

## Target (product vision)

```mermaid
flowchart TB
    runner["👟 Runner<br/><i>Medal wall, calendar,<br/>friends and their plans</i>"]
    coach["📋 Coach / club<br/><i>e.g. Team 404:<br/>sees the athletes' seasons</i>"]
    admin["🛠️ Admin<br/><i>Moderates the catalogue</i>"]

    mh["<b>MedalHang</b><br/>Medals, certificates, badges,<br/>race calendar, social network"]

    storage[("☁️ File storage<br/>(S3 / Cloudflare R2)<br/><i>medal photos, certificates, videos</i>")]:::planned
    email["✉️ Email / Web Push<br/><i>reminders</i>"]:::planned
    organizers["🌐 Organiser websites<br/><i>race source (scrapers)</i>"]:::planned
    llm["🤖 LLM API<br/><i>data extraction from pages,<br/>race plan</i>"]:::planned
    bq[("📊 BigQuery<br/><i>analytics, A/B tests</i>")]:::planned
    strava["🟠 Strava API<br/><i>run import (maybe)</i>"]:::planned

    runner --> mh
    coach --> mh
    admin --> mh
    mh --> storage
    mh --> email
    mh --> organizers
    mh --> llm
    mh --> bq
    mh -.-> strava

    classDef planned stroke-dasharray: 5 5
```

## Notes

- **Coach** appears as a separate role because their scenario is different: they look not at their own season but at the seasons of every athlete in the club. This will affect the data model (a `club_members` table with a `coach` role).
- **File storage** is separate from the database: photos and videos don't go into Postgres. The database stores only the file key (`medal_photo_key`), and the bytes live in object storage. It is cheaper, faster and easy to serve through a CDN.
- **BigQuery** does not replace Postgres. Postgres serves the application (fast small queries, transactions), BigQuery serves analytics (heavy aggregations over millions of events). This is the classic **OLTP vs OLAP** split.
- **Strava** is a question mark: it is handy for importing results, but their API terms limit what can be shown to other users. We postpone the decision until the social phase.
