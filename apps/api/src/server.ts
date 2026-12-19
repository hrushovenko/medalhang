import { createApp } from "./create-app.js";
import { createDb } from "./db/client.js";
import { env } from "./env.js";

const { db, pool } = createDb(env.DATABASE_URL);
const app = await createApp({
  db,
  webOrigin: env.WEB_ORIGIN,
  trustProxyHops: env.TRUST_PROXY_HOPS,
  logger: true,
});

// Graceful shutdown: finish in-flight requests, then close DB connections.
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, async () => {
    await app.close();
    await pool.end();
    process.exit(0);
  });
}

await app.listen(env.PORT, "0.0.0.0");
