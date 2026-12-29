import { expect, test } from "@playwright/test";

import { getIds, stateOf } from "./support/people";

test("signing in needs no mouse", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").focus();
  await page.keyboard.type("nobody@demo.test");
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Password", { exact: true })).toBeFocused();
  await page.keyboard.type("wrong-password");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert").filter({ hasText: "incorrect" })).toBeVisible();
});

test.describe("inside the clinic", () => {
  test.use({ storageState: stateOf("doctor") });

  test("the first stop skips the menu", async ({ page }) => {
    await page.goto("/app/patients");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => document.activeElement?.closest("main") !== null)).toBe(true);
  });

  test("a dialog holds the focus, closes with Escape and gives the focus back", async ({ page, request }) => {
    const { privateVisit } = await getIds(request);
    await page.goto(`/app/consultations/${privateVisit}`);
    const opener = page.getByRole("button", { name: /share with patient/i }).first();
    await opener.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog").or(page.getByRole("alertdialog"));
    await expect(dialog).toBeVisible();
    for (let press = 0; press < 6; press += 1) {
      await page.keyboard.press("Tab");
      expect(await dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true);
    }
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();
  });
});
