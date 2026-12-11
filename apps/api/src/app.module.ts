import { type DynamicModule, Module } from "@nestjs/common";
import { LoggerModule } from "nestjs-pino";
import type { DestinationStream } from "pino";
import type { Db } from "./db/client.js";
import { DbModule } from "./db/db.module.js";
import { HealthController } from "./health.controller.js";
import { AuthModule } from "./modules/auth/auth.module.js";
import { RacesModule } from "./modules/races/races.module.js";
import { SeasonModule } from "./modules/season/season.module.js";

export type AppModuleOptions = {
  db: Db;
  logger: boolean;
  // Where logs go; stdout when omitted. Tests pass an in-memory stream to read them.
  logStream?: DestinationStream;
};

// Root module. A dynamic module (forRoot) instead of a static @Module so the server and
// the tests can hand in their own database and logging, like buildApp({ db }) did.
@Module({})
export class AppModule {
  static forRoot({ db, logger, logStream }: AppModuleOptions): DynamicModule {
    return {
      module: AppModule,
      imports: [
        LoggerModule.forRoot({
          pinoHttp: [
            {
              enabled: logger,
              // The id is already set by the requestId middleware; reuse it.
              genReqId: (req) => req.id,
              // req.log lines carry just `reqId` (as Fastify did), not the whole request.
              quietReqLogger: true,
              // pino-http logs all headers by default; a session cookie in the logs would let
              // anyone who can read them log in as that user.
              redact: ["req.headers.cookie", 'res.headers["set-cookie"]'],
            },
            logStream ?? process.stdout,
          ],
        }),
        DbModule.forRoot(db),
        AuthModule,
        RacesModule,
        SeasonModule,
      ],
      controllers: [HealthController],
    };
  }
}
