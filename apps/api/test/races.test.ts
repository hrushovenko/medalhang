import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { CreateRaceInput, Race, UpdateRaceInput } from "@medalhang/shared";
import { eq } from "drizzle-orm";
import { raceDistances, races, seasonEntries } from "../src/db/schema.js";
import { loginAs, setupTestApp } from "./helpers.js";

const ctx = await setupTestApp();

beforeEach(() => ctx.reset());
afterAll(() => ctx.close());

const halfMarathon: CreateRaceInput = {
  name: "Test Half",
  city: "Kyiv",
  country: "UA",
  startDate: "2030-04-20",
  distances: [
    { label: "10K", distanceM: 10000 },
    { label: "Half marathon", distanceM: 21097 },
  ],
};

const trail: CreateRaceInput = {
  name: "Test Trail",
  city: "Yaremche",
  country: "UA",
  startDate: "2030-07-10",
  distances: [{ label: "Trail 50K", distanceM: 50000 }],
};

async function createRace(input: CreateRaceInput) {
  const { cookie } = await loginAs(ctx.app, ctx.db, "admin");
  return ctx.app.inject({
    method: "POST",
    url: "/api/races",
    headers: { cookie },
    payload: input,
  });
}

describe("POST /api/races", () => {
  it("lets an admin create a race with distances and a slug", async () => {
    const res = await createRace(halfMarathon);
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ slug: "test-half-2030", city: "Kyiv" });
    expect(res.json().distances).toHaveLength(2);
  });

  // Requirement changed: until races are imported, runners add them by hand, so any
  // logged-in user may create one (was admin-only, 403 for users).
  it("returns 401 for guests and lets any logged-in user add a race as its creator", async () => {
    const guest = await ctx.app.inject({
      method: "POST",
      url: "/api/races",
      payload: halfMarathon,
    });
    expect(guest.statusCode).toBe(401);

    const { cookie, userId } = await loginAs(ctx.app, ctx.db, "user");
    const user = await ctx.app.inject({
      method: "POST",
      url: "/api/races",
      headers: { cookie },
      payload: halfMarathon,
    });
    expect(user.statusCode).toBe(201);
    expect(user.json().createdBy).toBe(userId);
  });

  it("rejects a duplicate race in the same year with 409", async () => {
    await createRace(halfMarathon);
    const res = await createRace(halfMarathon);
    expect(res.statusCode).toBe(409);
  });

  it("treats the same name in another case as a duplicate", async () => {
    await createRace(halfMarathon);
    const res = await createRace({ ...halfMarathon, name: "TEST HALF" });
    expect(res.statusCode).toBe(409);
  });
});

describe("GET /api/races", () => {
  beforeEach(async () => {
    await createRace(halfMarathon);
    await createRace(trail);
  });

  it("lists races sorted by date with total", async () => {
    const res = await ctx.app.inject({ method: "GET", url: "/api/races" });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.total).toBe(2);
    expect(body.items.map((r: { name: string }) => r.name)).toEqual(["Test Half", "Test Trail"]);
  });

  it("filters by city (case-insensitive) and by text", async () => {
    const byCity = await ctx.app.inject({ method: "GET", url: "/api/races?city=kyiv" });
    expect(byCity.json().items).toHaveLength(1);

    const byText = await ctx.app.inject({ method: "GET", url: "/api/races?q=trail" });
    expect(byText.json().items[0].name).toBe("Test Trail");
  });

  it("filters by distance range: race matches if any distance fits", async () => {
    const res = await ctx.app.inject({ method: "GET", url: "/api/races?minKm=21&maxKm=22" });
    expect(res.json().items.map((r: { name: string }) => r.name)).toEqual(["Test Half"]);
  });

  it("filters by date range", async () => {
    const res = await ctx.app.inject({
      method: "GET",
      url: "/api/races?from=2030-06-01&to=2030-12-31",
    });
    expect(res.json().items.map((r: { name: string }) => r.name)).toEqual(["Test Trail"]);
  });

  it("paginates", async () => {
    const res = await ctx.app.inject({ method: "GET", url: "/api/races?limit=1&page=2" });
    expect(res.json()).toMatchObject({ total: 2, page: 2, limit: 1 });
    expect(res.json().items[0].name).toBe("Test Trail");
  });

  it("returns 400 for an invalid query", async () => {
    const res = await ctx.app.inject({ method: "GET", url: "/api/races?from=yesterday" });
    expect(res.statusCode).toBe(400);
  });
});

describe("GET /api/races/:slug", () => {
  it("returns a race or 404", async () => {
    await createRace(halfMarathon);
    const ok = await ctx.app.inject({ method: "GET", url: "/api/races/test-half-2030" });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().distances).toHaveLength(2);

    const missing = await ctx.app.inject({ method: "GET", url: "/api/races/nope" });
    expect(missing.statusCode).toBe(404);
  });
});

describe("PUT /api/races/:id", () => {
  let owner: { cookie: string; userId: string };
  let race: Race;

  beforeEach(async () => {
    owner = await loginAs(ctx.app, ctx.db, "user");
    const res = await ctx.app.inject({
      method: "POST",
      url: "/api/races",
      headers: { cookie: owner.cookie },
      payload: { ...halfMarathon, website: "https://half.example" },
    });
    race = res.json();
  });

  function put(cookie: string | undefined, payload: unknown, id = race.id) {
    return ctx.app.inject({
      method: "PUT",
      url: `/api/races/${id}`,
      headers: cookie ? { cookie } : {},
      payload: payload as Record<string, unknown>,
    });
  }

  function distance(label: string) {
    const d = race.distances.find((x) => x.label === label);
    if (!d) throw new Error(`No distance ${label}`);
    return d;
  }

  // The same race with the given changes, as the edit form sends it.
  function edited(changes: Partial<UpdateRaceInput>): UpdateRaceInput {
    return {
      name: race.name,
      city: race.city,
      country: race.country,
      startDate: race.startDate,
      website: race.website ?? undefined,
      distances: race.distances.map((d) => ({ id: d.id, label: d.label, distanceM: d.distanceM })),
      ...changes,
    };
  }

  async function addToSeason(label: string) {
    const runner = await loginAs(ctx.app, ctx.db, "user");
    const res = await ctx.app.inject({
      method: "POST",
      url: "/api/me/season",
      headers: { cookie: runner.cookie },
      payload: { raceDistanceId: distance(label).id, priority: "A" },
    });
    expect(res.statusCode).toBe(201);
    return runner;
  }

  it("lets the creator change every field and the distances; the slug stays", async () => {
    const tenK = distance("10K");
    const res = await put(owner.cookie, {
      name: "Renamed Half",
      city: "Lviv",
      country: "UA",
      startDate: "2031-05-01",
      description: "Now in Lviv",
      // website left out: cleared. 10K renamed in place, Half marathon removed, 5K added.
      distances: [
        { id: tenK.id, label: "10K road", distanceM: 10000 },
        { label: "5K", distanceM: 5000 },
      ],
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      id: race.id,
      slug: "test-half-2030",
      name: "Renamed Half",
      city: "Lviv",
      startDate: "2031-05-01",
      website: null,
      description: "Now in Lviv",
      createdBy: owner.userId,
    });
    const distances = res.json().distances as Race["distances"];
    expect(distances.map((d) => [d.label, d.distanceM])).toEqual([
      ["5K", 5000],
      ["10K road", 10000],
    ]);
    expect(distances.find((d) => d.label === "10K road")?.id).toBe(tenK.id);

    const fetched = await ctx.app.inject({ method: "GET", url: "/api/races/test-half-2030" });
    expect(fetched.json().name).toBe("Renamed Half");
  });

  it("keeps season entries attached when their distance is renamed or changes length", async () => {
    const runner = await addToSeason("Half marathon");
    const half = distance("Half marathon");
    const res = await put(
      owner.cookie,
      edited({
        startDate: "2030-10-01",
        distances: [
          { id: distance("10K").id, label: "10K", distanceM: 10000 },
          { id: half.id, label: "Half", distanceM: 21100 },
        ],
      }),
    );
    expect(res.statusCode).toBe(200);
    const season = await ctx.app.inject({
      method: "GET",
      url: "/api/me/season",
      headers: { cookie: runner.cookie },
    });
    expect(season.json()).toMatchObject([
      {
        race: { startDate: "2030-10-01" },
        distance: { id: half.id, label: "Half", distanceM: 21100 },
      },
    ]);
  });

  it("refuses to remove a distance that is in someone's season, and changes nothing", async () => {
    await addToSeason("Half marathon");
    await addToSeason("Half marathon");
    const res = await put(
      owner.cookie,
      edited({
        name: "Should not stick",
        distances: [{ id: distance("10K").id, label: "10K", distanceM: 10000 }],
      }),
    );
    expect(res.statusCode).toBe(409);
    expect(res.json().error).toBe(
      "Half marathon is in 2 runners' seasons, so it can't be removed. You can rename it or change its length.",
    );

    const fetched = (
      await ctx.app.inject({ method: "GET", url: "/api/races/test-half-2030" })
    ).json();
    expect(fetched.name).toBe("Test Half");
    expect(fetched.distances).toHaveLength(2);
  });

  it("removes a distance nobody has planned", async () => {
    await addToSeason("Half marathon");
    const res = await put(
      owner.cookie,
      edited({
        distances: [{ id: distance("Half marathon").id, label: "Half marathon", distanceM: 21097 }],
      }),
    );
    expect(res.statusCode).toBe(200);
    expect(res.json().distances.map((d: { label: string }) => d.label)).toEqual(["Half marathon"]);
  });

  it("frees the old name after a rename: a new race may take it, with a free slug", async () => {
    expect((await put(owner.cookie, edited({ name: "Lviv Half" }))).statusCode).toBe(200);
    const res = await createRace(halfMarathon); // "Test Half", 2030 again
    expect(res.statusCode).toBe(201);
    // The renamed race still holds test-half-2030.
    expect(res.json().slug).toBe("test-half-2030-2");
  });

  it("refuses a rename or a date change that duplicates another race in that year", async () => {
    await createRace({ ...trail, name: "Other Race", startDate: "2030-08-01" });
    const sameName = await put(owner.cookie, edited({ name: "other race" }));
    expect(sameName.statusCode).toBe(409);
    expect(sameName.json().error).toBe("Race with this name and year already exists");

    // Same name in another year is fine; moving into that year is not.
    expect(
      (await put(owner.cookie, edited({ name: "Other Race", startDate: "2031-08-01" }))).statusCode,
    ).toBe(200);
    expect(
      (await put(owner.cookie, edited({ name: "Other Race", startDate: "2030-09-01" }))).statusCode,
    ).toBe(409);
  });

  it("still lets an existing same-name, same-year race be edited", async () => {
    // Older data can hold two such races (the duplicate check used to compare slugs).
    await ctx.db.insert(races).values({
      slug: "test-half-2030-old",
      name: "Test Half",
      city: "Kyiv",
      startDate: "2030-09-01",
    });
    const res = await put(owner.cookie, edited({ description: "Fixed the description" }));
    expect(res.statusCode).toBe(200);
    expect(res.json().description).toBe("Fixed the description");
  });

  it("lets an admin edit any race", async () => {
    const admin = await loginAs(ctx.app, ctx.db, "admin");
    const res = await put(admin.cookie, edited({ name: "Admin Fix" }));
    expect(res.statusCode).toBe(200);
    expect(res.json().name).toBe("Admin Fix");
  });

  it("returns 401 for guests and 403 for someone else's race", async () => {
    expect((await put(undefined, edited({ name: "Guest" }))).statusCode).toBe(401);
    const stranger = await loginAs(ctx.app, ctx.db, "user");
    const res = await put(stranger.cookie, edited({ name: "Stranger" }));
    expect(res.statusCode).toBe(403);
    const fetched = (
      await ctx.app.inject({ method: "GET", url: "/api/races/test-half-2030" })
    ).json();
    expect(fetched.name).toBe("Test Half");
  });

  it("returns 404 for an unknown race", async () => {
    const res = await put(owner.cookie, edited({}), "00000000-0000-4000-8000-000000000000");
    expect(res.statusCode).toBe(404);
  });

  it("returns 400 for a bad body, a malformed id or a distance of another race", async () => {
    const empty = await put(owner.cookie, edited({ distances: [] }));
    expect(empty.statusCode).toBe(400);
    expect(empty.json().details).toHaveProperty("distances");

    const twice = await put(
      owner.cookie,
      edited({
        distances: [
          { id: distance("10K").id, label: "10K", distanceM: 10000 },
          { id: distance("10K").id, label: "10K again", distanceM: 10000 },
        ],
      }),
    );
    expect(twice.statusCode).toBe(400);

    expect((await put(owner.cookie, edited({}), "not-a-uuid")).statusCode).toBe(400);

    const other = (await createRace(trail)).json<Race>();
    const foreign = await put(
      owner.cookie,
      edited({ distances: [{ id: other.distances[0]!.id, label: "Stolen", distanceM: 50000 }] }),
    );
    expect(foreign.statusCode).toBe(400);
    expect(foreign.json().error).toBe("A distance doesn't belong to this race");
  });

  it("the database refuses to delete a distance in someone's season", async () => {
    await addToSeason("10K");
    await expect(
      ctx.db.delete(raceDistances).where(eq(raceDistances.id, distance("10K").id)),
    ).rejects.toMatchObject({
      cause: { code: "23503", constraint: "season_entries_distance_race_fk" },
    });
    expect(await ctx.db.select().from(seasonEntries)).toHaveLength(1);
  });
});
