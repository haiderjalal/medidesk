import { expect, test } from "@playwright/test";

import { findAccessibilityProblems } from "./support/accessibility";
import { getIds, stateOf, type Person, type SeedIds } from "./support/people";

const PAGES: Record<Person | "visitor", (ids: SeedIds) => string[]> = {
  visitor: () => ["/", "/login", "/register", "/forgot-password", "/clinics/city-care"],
  reception: ({ patient }) => [
    "/app/dashboard", "/app/calendar", "/app/appointments", "/app/appointments/new", "/app/booking-requests", "/app/waiting-room", "/app/patients", "/app/patients/new",
    `/app/patients/${patient}`, `/app/patients/${patient}/edit`, `/app/patients/${patient}/appointments`, `/app/patients/${patient}/billing`, `/app/patients/${patient}/consent`,
    "/app/billing/invoices", "/app/billing/invoices/new", "/app/billing/payments",
  ],
  doctor: ({ patient, visit }) => ["/app/dashboard", `/app/patients/${patient}/history`, `/app/patients/${patient}/visits`, `/app/patients/${patient}/documents`, `/app/patients/${patient}/forms`, "/app/consultations", `/app/consultations/${visit}`, "/app/medicines"],
  owner: () => [
    "/app/dashboard", "/app/services", "/app/availability", "/app/specialties", "/app/intake-forms", "/app/clinical-templates", "/app/staff", "/app/reports", "/app/reports/activity", "/app/reports/clinical", "/app/reports/unpaid",
    "/app/settings", "/app/settings/locations", "/app/settings/public-page", "/app/settings/notifications", "/app/settings/roles", "/app/settings/subscription", "/app/settings/support", "/app/settings/audit-log", "/app/settings/access-log", "/app/settings/export", "/account/security",
  ],
  patient: ({ account, visit }) => [`/portal/${account}`, `/portal/${account}/appointments`, `/portal/${account}/appointments/book`, `/portal/${account}/records`, `/portal/${account}/records/visits/${visit}`, `/portal/${account}/forms`],
  admin: ({ clinic }) => ["/platform", "/platform/clinics", `/platform/clinics/${clinic}`, "/platform/plans", "/platform/payments", "/platform/support"],
  otherOwner: () => ["/app/dashboard"],
  newcomer: () => [],
};

/** Every page opens, has one main heading, fits the screen, and passes the automatic WCAG 2.1 A and AA checks. */
for (const [person, list] of Object.entries(PAGES) as [Person | "visitor", (ids: SeedIds) => string[]][]) {
  if (person === "newcomer") continue;
  test.describe(person, () => {
    test.use({ storageState: person === "visitor" ? { cookies: [], origins: [] } : stateOf(person) });
    test("pages work and are accessible", async ({ page, request }) => {
      test.setTimeout(150_000);
      const problems: string[] = [];
      let path = "";
      page.on("pageerror", (error) => problems.push(`${path}: script error ${error.message}`));
      page.on("console", (message) => { if (message.type() === "error") problems.push(`${path}: console ${message.text().slice(0, 200)}`); });
      for (path of list(await getIds(request))) {
        const response = await page.goto(path, { waitUntil: "load" });
        if (!response?.ok()) problems.push(`${path}: answered ${response?.status()}`);
        if (new URL(page.url()).pathname !== path) problems.push(`${path}: sent to ${new URL(page.url()).pathname}`);
        await expect(page.locator("[aria-busy=true]")).toHaveCount(0);
        await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
        const headings = await page.getByRole("heading", { level: 1 }).allInnerTexts();
        if (headings.length !== 1) problems.push(`${path}: main headings ${JSON.stringify(headings)}`);
        if (await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)) problems.push(`${path}: scrolls sideways`);
        problems.push(...await findAccessibilityProblems(page));
      }
      expect(problems).toEqual([]);
    });
  });
}
