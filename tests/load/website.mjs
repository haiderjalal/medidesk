/**
 * Many people using the site at once. Run it against a test deployment, never the live site:
 *   LOAD_URL=https://test.example LOAD_EMAIL=… LOAD_PASSWORD=… npm run test:load:website
 * It signs in once and then only reads pages. LOAD_PEOPLE (20) and LOAD_SECONDS (30) are optional.
 */
import { chromium } from "@playwright/test";

const { LOAD_URL, LOAD_EMAIL, LOAD_PASSWORD } = process.env;
const people = Math.min(Number(process.env.LOAD_PEOPLE ?? 20), 200);
const seconds = Math.min(Number(process.env.LOAD_SECONDS ?? 30), 300);
const PAGES = ["/app/dashboard", "/app/patients", "/app/appointments", "/app/waiting-room", "/app/calendar"];
/** What a person does between two pages. */
const THINK_MS = [1_000, 3_000];

const stop = (message) => {
  console.error(message);
  process.exit(1);
};
if (!LOAD_URL || !LOAD_EMAIL || !LOAD_PASSWORD) stop("Set LOAD_URL, LOAD_EMAIL and LOAD_PASSWORD first.");
const site = new URL(LOAD_URL);
if (site.hostname === "medidesk.musme.co") stop("This is the live site. Load tests may only run against a test deployment.");

const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage();
await page.goto(new URL("/login", site).href);
await page.getByLabel("Email").fill(LOAD_EMAIL);
await page.getByLabel("Password", { exact: true }).fill(LOAD_PASSWORD);
await page.getByRole("button", { name: "Sign in" }).click();
await page.waitForURL(/\/app/);
await page.goto(new URL("/app/dashboard", site).href);
const cookie = (await page.context().cookies()).map(({ name, value }) => `${name}=${value}`).join("; ");
await browser.close();

const times = new Map(PAGES.map((path) => [path, []]));
let failures = 0;
const until = Date.now() + seconds * 1_000;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function usePages(person) {
  await sleep(Math.random() * THINK_MS[1]);
  for (let step = person; Date.now() < until; step += 1) {
    const path = PAGES[step % PAGES.length];
    const start = performance.now();
    try {
      const response = await fetch(new URL(path, site), { headers: { cookie }, redirect: "manual", signal: AbortSignal.timeout(30_000) });
      const text = await response.text();
      if (response.status !== 200 || !text.includes("</html>")) failures += 1;
    } catch {
      failures += 1;
    }
    times.get(path).push(performance.now() - start);
    await sleep(THINK_MS[0] + Math.random() * (THINK_MS[1] - THINK_MS[0]));
  }
}
await Promise.all(Array.from({ length: people }, (_, person) => usePages(person)));

const at = (sorted, share) => Math.round(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ?? 0);
console.table([...times].map(([path, list]) => {
  const sorted = list.sort((a, b) => a - b);
  return { page: path, requests: sorted.length, "p50 ms": at(sorted, 0.5), "p95 ms": at(sorted, 0.95) };
}));
console.log(`${people} people for ${seconds} seconds, ${failures} failures.`);
process.exitCode = failures > 0 ? 1 : 0;
