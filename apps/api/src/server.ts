import { buildApp } from "./app.js";
import { createDb } from "./db/client.js";
import { env } from "./env.js";

const { db, pool } = createDb(env.DATABASE_URL);
const app = await buildApp({ db, webOrigin: env.WEB_ORIGIN, logger: true });

// Graceful shutdown: finish in-flight requests, then close DB connections.
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, async () => {
    await app.close();
    await pool.end();
    process.exit(0);
  });
}

await app.listen({ port: env.PORT, host: "0.0.0.0" });
