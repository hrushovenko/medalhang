import { defineConfig } from "tsup";
import swc from "unplugin-swc";

export default defineConfig({
  entry: ["src/server.ts"],
  format: "esm",
  target: "node22",
  clean: true,
  // The shared package ships TypeScript source, so bundle it into the server.
  noExternal: ["@medalhang/shared"],
  // esbuild doesn't emit decorator metadata, which Nest's DI needs: let SWC compile TS.
  esbuildPlugins: [swc.esbuild()],
});
