import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/server.ts"],
  format: "esm",
  target: "node22",
  clean: true,
  // The shared package ships TypeScript source, so bundle it into the server.
  noExternal: ["@medalhang/shared"],
});
