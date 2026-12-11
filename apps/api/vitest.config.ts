import swc from "unplugin-swc";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // Vitest compiles TypeScript with esbuild, which doesn't emit decorator metadata.
  // Nest's DI reads constructor parameter types from that metadata, so compile with SWC.
  plugins: [swc.vite()],
  test: {
    globalSetup: "./test/global-setup.ts",
    // Tests share one database, so run files one after another.
    fileParallelism: false,
    env: {
      DATABASE_URL:
        process.env.TEST_DATABASE_URL ??
        "postgres://medalhang:medalhang@localhost:5432/medalhang_test",
    },
  },
});
