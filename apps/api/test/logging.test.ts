import { afterAll, describe, expect, it, vi } from "vitest";
import { setupTestApp } from "./helpers.js";

// pino writes one JSON log line per write() call.
const lines: Record<string, unknown>[] = [];
const ctx = await setupTestApp({
  logStream: { write: (line: string) => void lines.push(JSON.parse(line)) },
});

afterAll(() => ctx.close());

describe("request logging", () => {
  it("logs each request with its reqId and never the session cookie", async () => {
    const res = await ctx.app.inject({
      method: "GET",
      url: "/api/health",
      headers: { cookie: "mh_session=super-secret-session-id" },
    });
    const id = res.headers["x-request-id"];

    // pino-http writes the line when the response finishes; wait for it, no fixed sleep.
    const line = await vi.waitFor(() => {
      const found = lines.find((l) => l.reqId === id);
      if (!found) throw new Error("no log line for this request yet");
      return found;
    });

    expect(line).toMatchObject({ reqId: id, req: { headers: { cookie: "[Redacted]" } } });
    expect(JSON.stringify(lines)).not.toContain("super-secret-session-id");
  });
});
