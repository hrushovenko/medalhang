import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { CreateRaceInput } from "@medalhang/shared";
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

  it("returns 401 for guests and 403 for regular users", async () => {
    const guest = await ctx.app.inject({ method: "POST", url: "/api/races", payload: halfMarathon });
    expect(guest.statusCode).toBe(401);

    const { cookie } = await loginAs(ctx.app, ctx.db, "user");
    const user = await ctx.app.inject({
      method: "POST",
      url: "/api/races",
      headers: { cookie },
      payload: halfMarathon,
    });
    expect(user.statusCode).toBe(403);
  });

  it("rejects a duplicate race in the same year with 409", async () => {
    await createRace(halfMarathon);
    const res = await createRace(halfMarathon);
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
