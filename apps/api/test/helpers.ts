import bcrypt from "bcryptjs";
import { sql } from "drizzle-orm";
import type { RequestListener } from "node:http";
import { Controller, Get, type Type } from "@nestjs/common";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { Test } from "@nestjs/testing";
import inject, { type InjectOptions, type Response } from "light-my-request";
import type { DestinationStream } from "pino";
import { AppModule } from "../src/app.module.js";
import { configureApp, NEST_APP_OPTIONS } from "../src/create-app.js";
import { createDb } from "../src/db/client.js";
import { users } from "../src/db/schema.js";

type TestRoute = { path: string; handler: () => unknown };

// A controller made at runtime for a test-only route (e.g. one that throws, to exercise
// the 500 handler). The global "api" prefix is added by Nest, so strip it from the path.
function testController({ path, handler }: TestRoute): Type<unknown> {
  @Controller()
  class TestRouteController {
    @Get(path.replace(/^\/api\//, ""))
    handle() {
      return handler();
    }
  }
  return TestRouteController;
}

// Logging is off unless a test passes a stream to read the log lines from.
export async function setupTestApp({
  logStream,
  trustProxyHops = 0,
}: { logStream?: DestinationStream; trustProxyHops?: number } = {}) {
  const { db, pool } = createDb(process.env.DATABASE_URL!);
  const routes: TestRoute[] = [];
  let nest: NestExpressApplication | undefined;

  // Built on the first request, not here, so test files can register test routes first.
  async function ready() {
    if (nest) return nest;
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule.forRoot({ db, logger: Boolean(logStream), logStream })],
      controllers: routes.map(testController),
    }).compile();
    nest = configureApp(
      moduleRef.createNestApplication<NestExpressApplication>({
        ...NEST_APP_OPTIONS,
        logger: false,
      }),
      {
        webOrigin: "http://localhost:5173",
        trustProxyHops,
      },
    );
    await nest.init();
    return nest;
  }

  // Keeps the call shape of the Fastify app the tests were written against.
  // light-my-request is what Fastify's inject() uses internally; it drives any Node request
  // listener, here the Express app under Nest, without opening a port.
  const app = {
    async inject(options: InjectOptions): Promise<Response> {
      const server: RequestListener = (await ready()).getHttpAdapter().getInstance();
      return inject(server, options);
    },
    get(path: string, handler: TestRoute["handler"]) {
      if (nest) throw new Error("Register test routes before the first inject()");
      routes.push({ path, handler });
    },
  };

  async function reset() {
    await db.execute(sql`TRUNCATE users, sessions, races, race_distances, season_entries CASCADE`);
  }

  async function close() {
    await nest?.close();
    await pool.end();
  }

  return { app, db, reset, close };
}

export type TestApp = Awaited<ReturnType<typeof setupTestApp>>["app"];

function randomIp() {
  const octet = () => Math.floor(Math.random() * 256);
  return `10.${octet()}.${octet()}.${octet()}`;
}

// Returns the session cookie header for a freshly created user.
export async function loginAs(
  app: TestApp,
  db: ReturnType<typeof createDb>["db"],
  role: "user" | "admin" = "user",
) {
  const email = `${role}-${Math.random().toString(36).slice(2)}@test.dev`;
  const password = "password123";
  const [user] = await db
    .insert(users)
    .values({
      email,
      passwordHash: await bcrypt.hash(password, 4),
      displayName: role,
      role,
    })
    .returning({ id: users.id });
  const res = await app.inject({
    method: "POST",
    url: "/api/auth/login",
    payload: { email, password },
    // Its own address per login, so a file with many tests doesn't hit the per-IP limit.
    remoteAddress: randomIp(),
  });
  const cookie = res.cookies.find((c) => c.name === "mh_session");
  if (!cookie) throw new Error("Login failed in test helper");
  return { cookie: `mh_session=${cookie.value}`, userId: user!.id };
}
