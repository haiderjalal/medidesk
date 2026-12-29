import { expect, test as setup } from "@playwright/test";

import { emailOf, PASSWORD, stateOf, type Person } from "./support/people";

const START: Partial<Record<Person, RegExp>> = {
  owner: /\/app/, doctor: /\/app/, reception: /\/app/, otherOwner: /\/app/, patient: /\/portal/, admin: /\/two-step/,
};

for (const [person, address] of Object.entries(START) as [Person, RegExp][]) {
  setup(`${person} signs in with a password`, async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(emailOf(person));
    await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL(address);
    if (person === "admin") {
      // Typing the address does not skip the second step.
      await page.goto("/platform");
      await expect(page).toHaveURL(/two-step/);
      await page.getByLabel("6-digit code").fill("123456");
      await page.getByRole("button", { name: /continue|sign in|verify|confirm/i }).click();
      await page.waitForURL(/\/platform/);
    }
    await page.context().storageState({ path: stateOf(person) });
  });
}
