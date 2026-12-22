import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { CreateRaceInput, Race, SeasonEntry } from "@medalhang/shared";
import { seasonEntries, users } from "../src/db/schema.js";
import { loginAs, setupTestApp } from "./helpers.js";

const ctx = await setupTestApp();

afterAll(() => ctx.close());

const spring: CreateRaceInput = {
  name: "Spring Half",
  city: "Kyiv",
  country: "UA",
  startDate: "2030-04-20",
  distances: [
    { label: "10K", distanceM: 10000 },
    { label: "Half marathon", distanceM: 21097 },
  ],
};

const autumn: CreateRaceInput = {
  name: "Autumn Marathon",
  city: "Lviv",
  country: "UA",
  startDate: "2031-10-05",
  distances: [{ label: "Marathon", distanceM: 42195 }],
};

let springRace: Race;
let autumnRace: Race;
let alice: { cookie: string };
let bob: { cookie: string };

async function createRace(input: CreateRaceInput): Promise<Race> {
  const { cookie } = await loginAs(ctx.app, ctx.db, "admin");
  const res = await ctx.app.inject({
    method: "POST",
    url: "/api/races",
    headers: { cookie },
    payload: input,
  });
  return res.json();
}

function distanceId(race: Race, label: string): string {
  const distance = race.distances.find((d) => d.label === label);
  if (!distance) throw new Error(`No distance ${label} in ${race.name}`);
  return distance.id;
}

function addEntry(cookie: string, payload: Record<string, unknown>) {
  return ctx.app.inject({ method: "POST", url: "/api/me/season", headers: { cookie }, payload });
}

function listSeason(cookie: string, query = "") {
  return ctx.app.inject({ method: "GET", url: `/api/me/season${query}`, headers: { cookie } });
}

beforeEach(async () => {
  await ctx.reset();
  springRace = await createRace(spring);
  autumnRace = await createRace(autumn);
  alice = await loginAs(ctx.app, ctx.db, "user");
  bob = await loginAs(ctx.app, ctx.db, "user");
});

describe("POST /api/me/season", () => {
  it("adds a distance to the season with private/planned defaults and returns race + distance", async () => {
    const res = await addEntry(alice.cookie, {
      raceDistanceId: distanceId(springRace, "Half marathon"),
      priority: "A",
      targetTimeSec: 5400,
    });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({
      priority: "A",
      targetTimeSec: 5400,
      status: "planned",
      visibility: "private",
      race: { slug: "spring-half-2030", name: "Spring Half", startDate: "2030-04-20" },
      distance: { label: "Half marathon", distanceM: 21097 },
    });
  });

  it("returns 401 for guests", async () => {
    const res = await ctx.app.inject({
      method: "POST",
      url: "/api/me/season",
      payload: { raceDistanceId: distanceId(springRace, "10K"), priority: "B" },
    });
    expect(res.statusCode).toBe(401);
  });

  it("validates input with 400 and field errors", async () => {
    const res = await addEntry(alice.cookie, {
      raceDistanceId: "not-a-uuid",
      priority: "D",
      targetTimeSec: -5,
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().details).toHaveProperty("raceDistanceId");
    expect(res.json().details).toHaveProperty("priority");
    expect(res.json().details).toHaveProperty("targetTimeSec");
  });

  it("returns 404 for a distance that doesn't exist", async () => {
    const res = await addEntry(alice.cookie, {
      raceDistanceId: "00000000-0000-4000-8000-000000000000",
      priority: "C",
    });
    expect(res.statusCode).toBe(404);
  });

  it("rejects the same distance twice with 409, but another user can add it", async () => {
    const payload = { raceDistanceId: distanceId(springRace, "10K"), priority: "B" };
    expect((await addEntry(alice.cookie, payload)).statusCode).toBe(201);
    expect((await addEntry(alice.cookie, payload)).statusCode).toBe(409);
    expect((await addEntry(bob.cookie, payload)).statusCode).toBe(201);
  });

  it("allows one distance per race: another distance of the same race is a 409", async () => {
    const tenK = { raceDistanceId: distanceId(springRace, "10K"), priority: "B" };
    expect((await addEntry(alice.cookie, tenK)).statusCode).toBe(201);

    const half = await addEntry(alice.cookie, {
      raceDistanceId: distanceId(springRace, "Half marathon"),
      priority: "A",
    });
    expect(half.statusCode).toBe(409);
    expect(half.json().error).toBe(
      "This race is already in your season: you can run one distance per race",
    );

    // Another race is fine, and the rejected entry was not stored.
    const other = await addEntry(alice.cookie, {
      raceDistanceId: distanceId(autumnRace, "Marathon"),
      priority: "A",
    });
    expect(other.statusCode).toBe(201);
    const labels = (await listSeason(alice.cookie))
      .json()
      .map((e: SeasonEntry) => `${e.race.name} ${e.distance.label}`);
    expect(labels).toEqual([`${springRace.name} 10K`, `${autumnRace.name} Marathon`]);
  });

  it("refuses a second distance of one race even when both requests arrive at once", async () => {
    const [a, b] = await Promise.all([
      addEntry(alice.cookie, { raceDistanceId: distanceId(springRace, "10K"), priority: "B" }),
      addEntry(alice.cookie, {
        raceDistanceId: distanceId(springRace, "Half marathon"),
        priority: "A",
      }),
    ]);
    expect([a.statusCode, b.statusCode].sort()).toEqual([201, 409]);
    expect((await listSeason(alice.cookie)).json()).toHaveLength(1);
  });

  it("the database refuses a race_id that doesn't match the distance's race", async () => {
    const [user] = await ctx.db.select({ id: users.id }).from(users).limit(1);
    const insert = ctx.db.insert(seasonEntries).values({
      userId: user!.id,
      raceId: autumnRace.id, // the distance below belongs to the spring race
      raceDistanceId: distanceId(springRace, "10K"),
      priority: "B",
    });
    // Drizzle wraps the Postgres error; the cause names the constraint that refused it.
    await expect(insert).rejects.toMatchObject({
      cause: { code: "23503", constraint: "season_entries_distance_race_fk" }, // foreign_key_violation
    });
  });
});

describe("GET /api/me/season", () => {
  beforeEach(async () => {
    await addEntry(alice.cookie, {
      raceDistanceId: distanceId(autumnRace, "Marathon"),
      priority: "A",
    });
    await addEntry(alice.cookie, { raceDistanceId: distanceId(springRace, "10K"), priority: "C" });
    await addEntry(bob.cookie, {
      raceDistanceId: distanceId(springRace, "Half marathon"),
      priority: "A",
    });
  });

  it("lists only my entries, sorted by race date", async () => {
    const res = await listSeason(alice.cookie);
    expect(res.statusCode).toBe(200);
    const entries: SeasonEntry[] = res.json();
    expect(entries.map((e) => `${e.race.name} ${e.distance.label}`)).toEqual([
      "Spring Half 10K",
      "Autumn Marathon Marathon",
    ]);
  });

  it("filters by the race's calendar year", async () => {
    const res = await listSeason(alice.cookie, "?year=2031");
    expect(res.json().map((e: SeasonEntry) => e.race.name)).toEqual(["Autumn Marathon"]);
  });

  it("returns 400 for an invalid year and 401 for guests", async () => {
    expect((await listSeason(alice.cookie, "?year=abc")).statusCode).toBe(400);
    const guest = await ctx.app.inject({ method: "GET", url: "/api/me/season" });
    expect(guest.statusCode).toBe(401);
  });
});

describe("PATCH and DELETE /api/me/season/:id", () => {
  let entry: SeasonEntry;

  beforeEach(async () => {
    const res = await addEntry(alice.cookie, {
      raceDistanceId: distanceId(springRace, "Half marathon"),
      priority: "B",
      targetTimeSec: 6000,
    });
    entry = res.json();
  });

  function patch(cookie: string, id: string, payload: Record<string, unknown>) {
    return ctx.app.inject({
      method: "PATCH",
      url: `/api/me/season/${id}`,
      headers: { cookie },
      payload,
    });
  }

  it("updates fields and clears the target time with null", async () => {
    const res = await patch(alice.cookie, entry.id, {
      priority: "A",
      status: "registered",
      visibility: "friends",
      targetTimeSec: null,
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      id: entry.id,
      priority: "A",
      status: "registered",
      visibility: "friends",
      targetTimeSec: null,
    });
  });

  it("returns 400 for an empty update, a bad value or a malformed id", async () => {
    const empty = await patch(alice.cookie, entry.id, {});
    expect(empty.statusCode).toBe(400);
    expect(empty.json().details).toEqual({ _form: ["Nothing to update"] });
    expect((await patch(alice.cookie, entry.id, { status: "finished" })).statusCode).toBe(400);
    expect((await patch(alice.cookie, "abc", { priority: "A" })).statusCode).toBe(400);
  });

  it("treats another user's entry as not found and leaves it unchanged", async () => {
    const res = await patch(bob.cookie, entry.id, { priority: "C", targetTimeSec: 1 });
    expect(res.statusCode).toBe(404);

    const del = await ctx.app.inject({
      method: "DELETE",
      url: `/api/me/season/${entry.id}`,
      headers: { cookie: bob.cookie },
    });
    expect(del.statusCode).toBe(404);

    const [mine] = (await listSeason(alice.cookie)).json<SeasonEntry[]>();
    expect(mine).toMatchObject({ id: entry.id, priority: "B", targetTimeSec: 6000 });
    expect((await listSeason(bob.cookie)).json()).toEqual([]);
  });

  it("deletes my entry with 204, then it is gone (404 on a second delete)", async () => {
    const remove = () =>
      ctx.app.inject({
        method: "DELETE",
        url: `/api/me/season/${entry.id}`,
        headers: { cookie: alice.cookie },
      });
    expect((await remove()).statusCode).toBe(204);
    expect((await listSeason(alice.cookie)).json()).toEqual([]);
    expect((await remove()).statusCode).toBe(404);
  });

  it("returns 401 for guests", async () => {
    const res = await ctx.app.inject({
      method: "PATCH",
      url: `/api/me/season/${entry.id}`,
      payload: { priority: "A" },
    });
    expect(res.statusCode).toBe(401);
  });
});
