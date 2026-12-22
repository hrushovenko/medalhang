import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import cookieParser from "cookie-parser";
import { Logger } from "nestjs-pino";
import { AppModule } from "./app.module.js";
import { AllExceptionsFilter } from "./common/all-exceptions.filter.js";
import type { Db } from "./db/client.js";
import { REQUEST_ID_HEADER, requestId } from "./lib/request-id.js";

type AppOptions = {
  webOrigin: string;
  // How many reverse proxies (load balancer, CDN) stand in front of the API. req.ip, which
  // rate limiting counts by, is read from X-Forwarded-For only past that many proxies.
  // Too low: all users share the proxy's address. Too high: clients can fake their address.
  trustProxyHops: number;
};

// Options for creating the Nest app, used by createApp() and the test helper alike.
// Nest's default body parsers also accept application/x-www-form-urlencoded. A cross-site
// HTML form is a "simple" request (no CORS preflight), so with that parser an attacker page
// could POST /api/auth/login with the attacker's credentials and log the victim in as them
// (login CSRF). The API speaks JSON only: defaults off, JSON parser on in configureApp().
export const NEST_APP_OPTIONS = { bodyParser: false } as const;

// Global HTTP setup, shared by the server and the tests so both run the same app.
// Order matters: middleware registered with app.use() runs in this order, before Nest routing.
export function configureApp<T extends NestExpressApplication>(
  app: T,
  { webOrigin, trustProxyHops }: AppOptions,
): T {
  // Don't advertise the server stack to every client.
  app.disable("x-powered-by");
  app.set("trust proxy", trustProxyHops);
  app.use(requestId);
  app.useBodyParser("json");
  app.use(cookieParser());
  app.enableCors({
    origin: webOrigin.split(",").map((o) => o.trim()),
    credentials: true,
    // Let browser JS read the id when the web app is served from another origin.
    exposedHeaders: [REQUEST_ID_HEADER],
  });
  app.setGlobalPrefix("api");
  app.useGlobalFilters(new AllExceptionsFilter());
  return app;
}

type CreateAppOptions = AppOptions & {
  db: Db;
  logger?: boolean;
};

export async function createApp({
  db,
  webOrigin,
  trustProxyHops,
  logger = false,
}: CreateAppOptions) {
  const app = await NestFactory.create<NestExpressApplication>(AppModule.forRoot({ db, logger }), {
    // Hold Nest's startup logs until the pino logger is in place, so they are JSON too.
    ...NEST_APP_OPTIONS,
    bufferLogs: logger,
    logger: logger ? undefined : false,
  });
  if (logger) app.useLogger(app.get(Logger));
  return configureApp(app, { webOrigin, trustProxyHops });
}
