import { mergeConfig } from "vitest/config";

import base from "./vitest.config";

/** Slow on purpose, so it is not part of `npm test`. Run it with `npm run test:load`. */
const config = mergeConfig(base, { test: { hookTimeout: 180_000, testTimeout: 120_000 } });
config.test.include = ["tests/load/**/*.test.ts"];

export default config;
