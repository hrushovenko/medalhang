import { afterAll, describe, expect, it } from "vitest";
import { setupTestApp } from "./helpers.js";

const ctx = await setupTestApp();

// Test-only route to exercise the generic 500 handler (registered before the app is ready).
ctx.app.get("/api/__test/boom", async () => {
  throw new Error("secret internal detail");
});

afterAll(() => ctx.close());

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe("request id", () => {
  it("generates a UUID and returns it in x-request-id", async () => {
    const res = await ctx.app.inject({ method: "GET", url: "/api/health" });
    expect(res.statusCode).toBe(200);
    expect(res.headers["x-request-id"]).toMatch(UUID);
  });

  it("gives every request its own id", async () => {
    const a = await ctx.app.inject({ method: "GET", url: "/api/health" });
    const b = await ctx.app.inject({ method: "GET", url: "/api/health" });
    expect(a.headers["x-request-id"]).not.toBe(b.headers["x-request-id"]);
  });

  it("reuses a valid incoming x-request-id", async () => {
    const res = await ctx.app.inject({
      method: "GET",
      url: "/api/health",
      headers: { "x-request-id": "lb-abc_123.4" },
    });
    expect(res.headers["x-request-id"]).toBe("lb-abc_123.4");
  });

  it("replaces an unsafe or oversized incoming id", async () => {
    for (const bad of ["evil\" injected=1", "a".repeat(129), ""]) {
      const res = await ctx.app.inject({
        method: "GET",
        url: "/api/health",
        headers: { "x-request-id": bad },
      });
      expect(res.headers["x-request-id"]).toMatch(UUID);
    }
  });

  it("is present on 400 and 404 responses", async () => {
    const notFound = await ctx.app.inject({ method: "GET", url: "/api/races/no-such-race" });
    expect(notFound.statusCode).toBe(404);
    expect(notFound.headers["x-request-id"]).toMatch(UUID);

    const invalid = await ctx.app.inject({ method: "GET", url: "/api/races?page=0" });
    expect(invalid.statusCode).toBe(400);
    expect(invalid.headers["x-request-id"]).toMatch(UUID);
  });

  it("returns the id in a 500 body without leaking internals", async () => {
    const res = await ctx.app.inject({ method: "GET", url: "/api/__test/boom" });
    expect(res.statusCode).toBe(500);
    expect(res.json()).toEqual({
      error: "Internal server error",
      requestId: res.headers["x-request-id"],
    });
    expect(res.body).not.toContain("secret internal detail");
  });
});
