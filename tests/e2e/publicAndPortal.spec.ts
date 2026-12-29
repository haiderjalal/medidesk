import { expect, test } from "@playwright/test";

import { getIds, stateOf } from "./support/people";

test("a visitor asks for a time and reception sees the request", async ({ page, browser }) => {
  await page.goto("/clinics/city-care");
  await page.getByRole("radio").first().check({ force: true });
  await page.getByLabel("Patient's name").fill("Usman Visitor");
  await page.getByLabel("Phone number").fill("0300 7654321");
  await page.getByRole("button", { name: "Request this time" }).click();
  await expect(page.getByText("Your request was sent")).toBeVisible();
  const reception = await (await browser.newContext({ storageState: stateOf("reception") })).newPage();
  await reception.goto("/app/booking-requests");
  await expect(reception.getByText("Usman Visitor")).toBeVisible();
});

test("a patient sees the visit that was shared, and nobody else's records", async ({ browser, request }) => {
  const ids = await getIds(request);
  const page = await (await browser.newContext({ storageState: stateOf("patient") })).newPage();
  await page.goto(`/portal/${ids.account}/records/visits/${ids.visit}`);
  await expect(page.getByText("Come back in three months.")).toBeVisible();
  await page.goto(`/portal/${ids.account}/records/visits/${ids.privateVisit}`);
  await expect(page.locator("main")).toBeVisible();
  await expect(page.getByText("Not shared with the patient.")).toHaveCount(0);
  await page.goto(`/app/patients/${ids.patient}`);
  await expect(page.getByRole("heading", { name: "Fatima Noor" })).toHaveCount(0);
});

test("a visitor who is not signed in is sent to sign in", async ({ page, request }) => {
  const ids = await getIds(request);
  for (const path of ["/app/dashboard", `/app/patients/${ids.patient}`, "/platform", `/portal/${ids.account}`]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login/);
  }
  const file = await request.get(`/app/settings/export/${ids.clinic}/patients`, { maxRedirects: 0 });
  expect(file.headers().location).toContain("/login");
});

test("staff cannot open another clinic's patient or the platform", async ({ browser, request }) => {
  const ids = await getIds(request);
  for (const [person, patient, name] of [["otherOwner", ids.patient, "Fatima Noor"], ["owner", ids.otherPatient, "Zainab Private"], ["admin", ids.patient, "Fatima Noor"]] as const) {
    const context = await browser.newContext({ storageState: stateOf(person) });
    const page = await context.newPage();
    await page.goto(`/app/patients/${patient}`);
    await expect(page.locator("main")).toBeVisible();
    await expect(page.getByText(name)).toHaveCount(0);
    if (person !== "admin") {
      await page.goto("/platform/clinics");
      await expect(page.getByText("Other Clinic")).toHaveCount(0);
    }
    await context.close();
  }
});
