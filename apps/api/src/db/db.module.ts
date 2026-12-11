import { type DynamicModule, Global, Module } from "@nestjs/common";
import type { Db } from "./client.js";

// Injection token for the Drizzle instance. `Db` is a type, not a class, so Nest can't
// use it as a token: services ask for it explicitly with `@Inject(DB) db: Db`.
export const DB = Symbol("DB");

// The connection is created outside Nest (server.ts or the test helper) and handed in,
// the same way `buildApp({ db })` received it: tests pass the test database.
// @Global: every feature module can inject DB without importing DbModule.
@Global()
@Module({})
export class DbModule {
  static forRoot(db: Db): DynamicModule {
    return {
      module: DbModule,
      providers: [{ provide: DB, useValue: db }],
      exports: [DB],
    };
  }
}
