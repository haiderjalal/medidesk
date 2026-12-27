import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // The real package throws outside a React Server environment.
      "server-only": fileURLToPath(new URL("./tests/support/serverOnly.ts", import.meta.url)),
    },
  },
  oxc: { jsx: { runtime: "automatic" } },
  test: {
    // Every database test file holds a whole PostgreSQL in memory.
    maxWorkers: 4,
    globalSetup: ["./tests/support/globalSetup.ts"],
    include: ["tests/{unit,integration,component}/**/*.test.{ts,tsx}"], hookTimeout: 60_000, testTimeout: 20_000 },
});
