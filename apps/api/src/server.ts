import { Logger } from "nestjs-pino";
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
async function shutdown() {
  try {
    await app.close();
    await pool.end();
    process.exit(0);
  } catch (err) {
    app.get(Logger).error(err, "shutdown failed");
    process.exit(1);
  }
}
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => void shutdown());
}

await app.listen(env.PORT, "0.0.0.0");
