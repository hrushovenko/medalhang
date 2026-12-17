# ADR 0003: Runners add and edit races until races are imported

- **Status:** accepted
- **Date:** 2026-12-13

## Context

Only admins could add races (`@Roles("admin")` on `POST /api/races`), and nobody could edit one. In practice there is no admin team: each runner adds the races they need by hand, and will keep doing so until we import real events from other sites. A runner who made a typo, or whose race moved to another date, had no way to fix it.

A race is shared: other runners plan their season on its distances (`season_entries` points at a distance). An edit must not break or delete their plans.

## Decision

1. **Any logged-in user may add a race** (`@UseGuards(AuthGuard)`). The race records its creator in `created_by`.
2. **The creator may edit their race, and an admin may edit any race** (`PUT /api/races/:id`, full replacement). The check is in `RaceService.update`. Someone else gets **403**, not 404: races are public, so admitting one exists gives nothing away (season entries are private and answer 404).
3. **Distances are matched by id.** A distance sent with its id is updated in place, so season entries stay attached when it is renamed or its length changes. A distance without an id is new. An existing distance missing from the list is removed.
4. **A distance in someone's season can't be removed.** The API answers 409 with how many runners have it, and nothing in the edit is saved (one transaction). The guarantee is in the DB: the season entry's foreign key is `ON DELETE RESTRICT` (migration `0003`).
5. **The slug stays** after a rename or a date change, so links keep working. Because of that, a duplicate is defined as **the same name (case aside) in the same year**, not the same slug. A new race whose slug is still held by a renamed one gets `-2`, `-3`.

## Alternatives

- **Keep races admin-only and add an admin UI.** This fits a curated catalogue, but there are no curators. Every runner would wait on someone else to add their race.
- **Any user may edit any race (wiki style).** There's less friction, but one person can break another person's race, and we have no history or moderation to undo it.
- **Removing a distance also removes the season entries on it (cascade).** Simpler, but runners would lose their plans without being told.
- **Regenerate the slug on every rename or date change.** The year in the slug stays accurate, but links and bookmarks break. If we ever need both, we can add a redirect from old slugs.

## Consequences

- **The catalogue has no moderation yet.** Any runner can add a junk race. This is acceptable while users are few and add races for themselves. Import and moderation come later (ROADMAP).
- `RolesGuard` and `@Roles` stay in the code but no route uses them now. Admin rights live in one service check (`role === "admin"`).
- A race's slug may show an old year after its date moves. Slugs are identifiers, not data.
- The duplicate check (name + year) runs in the transaction but has no DB constraint behind it. Two simultaneous creates of the same name can both pass the check; then the unique slug index refuses one (409). A rename into a duplicate at the same moment as another rename could still slip through. This is rare enough to accept for now.
