import { defineConfig, devices } from "@playwright/test";

const APP = "http://localhost:3211";
const SUPABASE = "http://localhost:3212";
/** Every value the app reads is set here, so a local .env file can never point these tests at a real project. */
const env = {
  SITE_URL: APP, SUPABASE_URL: SUPABASE, SUPABASE_PUBLISHABLE_KEY: "e2e-public", SUPABASE_SECRET_KEY: "e2e-secret-0123456789abcdef",
  RESEND_API_KEY: "", EMAIL_FROM: "", CRON_SECRET: "",
};

/** Needs `npm run build` first. Uses the Chrome already installed, so no browser is downloaded. */
export default defineConfig({
  testDir: "tests/e2e",
  outputDir: "test-results",
  // One database is shared, and the main journey is one story.
  workers: process.env.CI ? 2 : 3,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  use: { baseURL: APP, channel: "chrome", actionTimeout: 10_000, contextOptions: { reducedMotion: "reduce" }, trace: "retain-on-failure" },
  projects: [
    { name: "sign-in", testMatch: "signIn.setup.ts" },
    { name: "desktop", testMatch: "*.spec.ts", dependencies: ["sign-in"], use: { ...devices["Desktop Chrome"], channel: "chrome" } },
    { name: "phone", testMatch: "pages.spec.ts", dependencies: ["sign-in"], use: { ...devices["Pixel 7"], channel: "chrome" } },
  ],
  webServer: [
    { command: "node tests/e2e/support/fakeSupabase.mjs", url: `${SUPABASE}/ids`, env: { ...env, FAKE_SUPABASE_PORT: "3212" }, timeout: 60_000, reuseExistingServer: false, stdout: "pipe" },
    { command: "node node_modules/next/dist/bin/next start -p 3211", url: `${APP}/api/health`, env, timeout: 60_000, reuseExistingServer: false, stdout: "ignore", stderr: "pipe" },
  ],
});
