import bcrypt from "bcryptjs";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { setupTestApp } from "./helpers.js";

const ctx = await setupTestApp();

beforeAll(() => ctx.reset());
beforeEach(() => ctx.reset());
afterAll(() => ctx.close());

const credentials = { email: "runner@test.dev", password: "password123", displayName: "Runner" };

describe("auth", () => {
  it("registers, sets an httpOnly cookie and returns the user via /me", async () => {
    const res = await ctx.app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: credentials,
    });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ email: credentials.email, role: "user" });
    expect(res.json()).not.toHaveProperty("passwordHash");

    const cookie = res.cookies.find((c) => c.name === "mh_session");
    expect(cookie?.httpOnly).toBe(true);

    const me = await ctx.app.inject({
      method: "GET",
      url: "/api/auth/me",
      headers: { cookie: `mh_session=${cookie!.value}` },
    });
    expect(me.statusCode).toBe(200);
    expect(me.json().email).toBe(credentials.email);
  });

  it("rejects duplicate email with 409", async () => {
    await ctx.app.inject({ method: "POST", url: "/api/auth/register", payload: credentials });
    const res = await ctx.app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: credentials,
    });
    expect(res.statusCode).toBe(409);
  });

  it("answers 409, not 500, when two registrations with one email arrive at once", async () => {
    // Open two DB connections first. Otherwise the second request waits for its connection
    // while the first one finishes, and the requests don't actually overlap.
    await Promise.all([1, 2].map(() => ctx.db.execute(sql`SELECT pg_sleep(0.05)`)));
    const register = () =>
      ctx.app.inject({ method: "POST", url: "/api/auth/register", payload: credentials });
    const statuses = (await Promise.all([register(), register()])).map((r) => r.statusCode);
    expect(statuses.sort()).toEqual([201, 409]);
  });

  it("returns the same 401 for wrong password and unknown email", async () => {
    await ctx.app.inject({ method: "POST", url: "/api/auth/register", payload: credentials });

    const wrongPassword = await ctx.app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: credentials.email, password: "nope-nope" },
    });
    const unknownEmail = await ctx.app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: "ghost@test.dev", password: "nope-nope" },
    });

    expect(wrongPassword.statusCode).toBe(401);
    expect(unknownEmail.statusCode).toBe(401);
    expect(wrongPassword.json().error).toBe(unknownEmail.json().error);
  });

  // The slow part of a login is bcrypt. Skipping it for unknown emails would let response
  // times reveal who has an account. Measuring time is flaky, so check that the work is done.
  it("does a full-cost password check for an unknown email too", async () => {
    const compare = vi.spyOn(bcrypt, "compare");
    try {
      const res = await ctx.app.inject({
        method: "POST",
        url: "/api/auth/login",
        payload: { email: "ghost@test.dev", password: "nope-nope" },
      });
      expect(res.statusCode).toBe(401);
      expect(compare).toHaveBeenCalledTimes(1);
      expect(bcrypt.getRounds(compare.mock.calls[0]![1])).toBe(10);
    } finally {
      compare.mockRestore();
    }
  });

  it("validates input with 400 and field errors", async () => {
    const res = await ctx.app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: { email: "not-an-email", password: "123", displayName: "" },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().details).toHaveProperty("email");
    expect(res.json().details).toHaveProperty("password");
  });

  it("accepts JSON only: a form-encoded login with valid credentials sets no session (login CSRF)", async () => {
    await ctx.app.inject({ method: "POST", url: "/api/auth/register", payload: credentials });
    // A cross-site HTML form can send this without a CORS preflight.
    const res = await ctx.app.inject({
      method: "POST",
      url: "/api/auth/login",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      payload: `email=${encodeURIComponent(credentials.email)}&password=${credentials.password}`,
    });
    expect(res.statusCode).toBe(400);
    expect(res.cookies.map((c) => c.name)).not.toContain("mh_session");
  });

  it("logout invalidates the session", async () => {
    const reg = await ctx.app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: credentials,
    });
    const cookie = `mh_session=${reg.cookies.find((c) => c.name === "mh_session")!.value}`;

    await ctx.app.inject({ method: "POST", url: "/api/auth/logout", headers: { cookie } });
    const me = await ctx.app.inject({ method: "GET", url: "/api/auth/me", headers: { cookie } });
    expect(me.statusCode).toBe(401);
  });
});
