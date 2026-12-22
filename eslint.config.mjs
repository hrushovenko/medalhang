import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import reactHooks from "eslint-plugin-react-hooks";
import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";

// ESLint looks for bugs; Prettier owns the formatting. Don't add style rules here.
export default defineConfig(
  globalIgnores([
    "**/dist",
    "**/dist-e2e",
    "**/playwright-report",
    "**/test-results",
    "apps/api/drizzle",
    ".claude",
  ]),
  {
    files: ["**/*.{ts,tsx}"],
    // The type-checked rules use the TypeScript compiler, so they catch what a plain linter
    // can't see: a promise nobody awaits, or an `any` leaking into typed code.
    extends: [js.configs.recommended, tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      // Async functions without an await are fine: they keep a signature async on purpose.
      "@typescript-eslint/require-await": "off",
      // `declare global { namespace Express }` is how Express's own types are extended.
      "@typescript-eslint/no-namespace": ["error", { allowDeclarations: true }],
    },
  },
  {
    files: ["apps/api/src/**/*.ts"],
    // False positives on constants used only inside decorators (@Param(pipe(idParams))).
    rules: { "no-useless-assignment": "off" },
  },
  {
    files: ["apps/api/test/**/*.ts"],
    // res.json() is `any`. Tests assert on those fields, so a wrong one fails the test anyway.
    rules: {
      "@typescript-eslint/no-unsafe-argument": "off",
      "@typescript-eslint/no-unsafe-assignment": "off",
      "@typescript-eslint/no-unsafe-call": "off",
      "@typescript-eslint/no-unsafe-member-access": "off",
    },
  },
  {
    files: ["apps/web/src/**/*.{ts,tsx}"],
    extends: [reactHooks.configs.flat.recommended],
  },
  // Last: turns off every rule that could disagree with Prettier.
  prettier,
);
