import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { setupTestApp, type TestApp } from "./helpers.js";

const ctx = await setupTestApp();
const proxied = await setupTestApp({ trustProxyHops: 1 });

beforeEach(() => ctx.reset());
afterAll(async () => {
  await ctx.close();
  await proxied.close();
});

// Counters live as long as the app, so every test uses its own addresses.
const LOGINS_PER_ACCOUNT = 10;
const REQUESTS_PER_IP = 100;

type Client = { ip: string; forwardedFor?: string };

function login(app: TestApp, { ip, forwardedFor }: Client, email: string, password: string) {
  return app.inject({
    method: "POST",
    url: "/api/auth/login",
    remoteAddress: ip,
    headers: forwardedFor ? { "x-forwarded-for": forwardedFor } : {},
    payload: { email, password },
  });
}

describe("rate limiting", () => {
  it("stops password guessing for one account, without locking its owner out elsewhere", async () => {
    const owner = { email: "runner@test.dev", password: "password123" };
    await ctx.app.inject({
      method: "POST",
      url: "/api/auth/register",
      remoteAddress: "192.0.2.1",
      payload: { ...owner, displayName: "Runner" },
    });

    const attacker = { ip: "192.0.2.2" };
    for (let i = 0; i < LOGINS_PER_ACCOUNT; i++) {
      expect((await login(ctx.app, attacker, owner.email, `guess-${i}`)).statusCode).toBe(401);
    }

    // Even the right password is refused now, in any spelling of the email.
    const blocked = await login(ctx.app, attacker, ` ${owner.email.toUpperCase()}`, owner.password);
    expect(blocked.statusCode).toBe(429);
    expect(blocked.json()).toEqual({ error: "Too many attempts. Please try again later." });
    expect(Number(blocked.headers["retry-after"])).toBeGreaterThan(0);
    expect(blocked.cookies).toEqual([]);

    expect((await login(ctx.app, attacker, "other@test.dev", "guess")).statusCode).toBe(401);
    expect(
      (await login(ctx.app, { ip: "192.0.2.3" }, owner.email, owner.password)).statusCode,
    ).toBe(200);
  });

  // Invalid bodies (400) count too and skip bcrypt, which keeps these loops fast.
  it.each(["login", "register"])("limits %s requests from one address", async (route) => {
    const send = (ip: string, i: number) =>
      ctx.app.inject({
        method: "POST",
        url: `/api/auth/${route}`,
        remoteAddress: ip,
        payload: { email: `user-${i}@test.dev`, password: "" },
      });
    const ip = route === "login" ? "192.0.2.10" : "192.0.2.11";
    for (let i = 0; i < REQUESTS_PER_IP; i++) expect((await send(ip, i)).statusCode).toBe(400);

    expect((await send(ip, REQUESTS_PER_IP)).statusCode).toBe(429);
    expect((await send("192.0.2.12", 0)).statusCode).toBe(400);
  });

  it("ignores X-Forwarded-For unless a proxy is configured, so it can't be used to dodge the limit", async () => {
    const send = (i: number) =>
      login(ctx.app, { ip: "192.0.2.20", forwardedFor: `198.51.100.${i}` }, "a@test.dev", "");
    for (let i = 0; i < LOGINS_PER_ACCOUNT; i++) expect((await send(i)).statusCode).toBe(400);
    expect((await send(LOGINS_PER_ACCOUNT)).statusCode).toBe(429);
  });

  it("tells clients behind a trusted proxy apart", async () => {
    const send = (forwardedFor: string) =>
      login(proxied.app, { ip: "192.0.2.30", forwardedFor }, "a@test.dev", "");
    for (let i = 0; i < LOGINS_PER_ACCOUNT; i++) {
      expect((await send("198.51.100.1")).statusCode).toBe(400);
    }
    // Only the address the proxy appended (the last one) counts, not what the client sent.
    expect((await send("203.0.113.9, 198.51.100.1")).statusCode).toBe(429);
    expect((await send("198.51.100.2")).statusCode).toBe(400);
  });
});
