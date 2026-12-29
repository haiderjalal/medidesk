import { expect, test, type Browser, type Page } from "@playwright/test";

import { findAccessibilityProblems } from "./support/accessibility";
import { stateOf, type Person } from "./support/people";

async function openAs(browser: Browser, person: Person): Promise<Page> {
  return (await browser.newContext({ storageState: stateOf(person) })).newPage();
}

/** One patient's whole visit, passed between the people who really do each part. */
test("a patient is registered, booked, seen, prescribed for, billed and paid", async ({ browser }, { repeatEachIndex }) => {
  // Its own name and phone, so that repeating the test does not look like a duplicate patient.
  const PATIENT = ["Hina Raza", "Omar Farooq", "Zubaida Khatoon", "Kamran Butt", "Shazia Lodhi", "Tariq Jameel"][repeatEachIndex % 6]!;
  test.setTimeout(120_000);
  const reception = await openAs(browser, "reception");
  const doctor = await openAs(browser, "doctor");
  let patientPath = "";
  const problems: string[] = [];
  const check = async (page: Page) => { problems.push(...await findAccessibilityProblems(page)); };

  await test.step("reception registers the patient", async () => {
    await reception.goto("/app/patients/new");
    await reception.getByLabel("Full name").fill(PATIENT);
    await reception.getByLabel("Gender").selectOption("female");
    await reception.getByLabel("Phone (optional)").fill(`0300 123451${repeatEachIndex % 6}`);
    await reception.getByRole("button", { name: "Register patient" }).click();
    await expect(reception.getByRole("heading", { name: PATIENT })).toBeVisible();
    patientPath = new URL(reception.url()).pathname;
  });

  await test.step("reception books an appointment, and the time is then taken", async () => {
    await reception.goto(`/app/appointments/new?patient=${patientPath.split("/").at(-1)}`);
    const time = reception.getByRole("radio").first();
    const label = await time.locator("xpath=..").innerText();
    await time.check({ force: true });
    await reception.getByRole("button", { name: "Book appointment" }).click();
    await reception.waitForURL(/\/app\/appointments\/[0-9a-f-]{36}$/);
    await reception.goto(`/app/appointments/new?patient=${patientPath.split("/").at(-1)}`);
    await expect(reception.getByRole("radio").first()).toBeAttached();
    await expect(reception.locator("fieldset").first().getByText(label, { exact: true })).toHaveCount(0);
  });

  await test.step("the doctor writes and signs the note", async () => {
    await doctor.goto(`${patientPath}/visits`);
    await doctor.getByRole("button", { name: /consultation/i }).first().click();
    await doctor.waitForURL(/\/app\/consultations\//);
    await doctor.getByLabel(/^plan/i).fill("Rest and fluids.");
    await check(doctor);
    await doctor.getByRole("button", { name: "Sign note" }).click();
    await expect(doctor.getByRole("button", { name: "Sign and finish" })).toBeVisible();
    await check(doctor);
    await doctor.getByRole("button", { name: "Sign and finish" }).click();
    await expect(doctor.getByRole("button", { name: "Sign note" })).toHaveCount(0);
    await expect(doctor.getByText("Rest and fluids.")).toBeVisible();
    // Signed means read-only, not merely saved.
    await expect(doctor.getByLabel(/^plan/i)).toHaveCount(0);
  });

  await test.step("the doctor signs a prescription", async () => {
    await doctor.getByRole("button", { name: "Write one" }).click();
    await doctor.waitForURL(/\/app\/prescriptions\//);
    await doctor.getByLabel("Medicine", { exact: true }).fill("Paracetamol");
    await doctor.getByLabel("Dose").fill("1 tablet");
    await doctor.getByLabel("How often").fill("Three times a day");
    await doctor.getByLabel("For how long").fill("5 days");
    await check(doctor);
    await doctor.getByRole("button", { name: "Sign prescription" }).click();
    await doctor.getByRole("button", { name: "Sign", exact: true }).click();
    await expect(doctor.getByText(/RX-\d+/).first()).toBeVisible();
    await check(doctor);
  });

  await test.step("reception cannot open the note", async () => {
    await reception.goto("/app/consultations");
    await expect(reception.getByText("Rest and fluids.")).toHaveCount(0);
    await expect(reception.getByRole("link", { name: PATIENT })).toHaveCount(0);
  });

  await test.step("reception bills the visit and takes the payment", async () => {
    await reception.goto(`/app/billing/invoices/new?patient=${patientPath.split("/").at(-1)}`);
    await reception.getByLabel("Add a service").selectOption({ index: 1 });
    await reception.getByRole("button", { name: "Issue invoice" }).click();
    await reception.getByRole("dialog").or(reception.getByRole("alertdialog")).getByRole("button", { name: "Issue invoice" }).click();
    await reception.waitForURL(/\/app\/billing\/invoices\/[0-9a-f-]{36}$/);
    await expect(reception.getByRole("button", { name: /Rs\s?2,000/ })).toBeVisible();
    await check(reception);
    await reception.getByRole("button", { name: /Rs\s?2,000/ }).click();
    await reception.waitForURL(/\/app\/billing\/payments\/[0-9a-f-]{36}$/);
    await expect(reception.getByText(/2,000/).first()).toBeVisible();
    await check(reception);
  });
  expect(problems).toEqual([]);
});

test("the owner exports records only after giving the password", async ({ browser }) => {
  const owner = await openAs(browser, "owner");
  await owner.goto("/app/settings/export");
  await owner.getByLabel("Your password").fill("not-the-password");
  await owner.getByRole("button", { name: "Prepare the files" }).click();
  await expect(owner.getByText("That password is not correct.")).toBeVisible();
  await owner.getByLabel("Your password").fill("Test-only-password-1");
  await owner.getByRole("button", { name: "Prepare the files" }).click();
  const link = owner.getByRole("link", { name: "Patients", exact: true }).and(owner.locator("[download]"));
  const address = await link.getAttribute("href");
  const [download] = await Promise.all([owner.waitForEvent("download"), link.click()]);
  expect(download.suggestedFilename()).toBe("city-care-patients.csv");
  const text = await (await owner.request.get(address!)).text();
  expect(text.charCodeAt(0)).toBe(0xfeff);
  expect(text).toContain("Fatima Noor");
  expect(text).not.toContain("Zainab Private");
  // The link is useless to anyone else, also inside the same clinic.
  const doctor = await openAs(browser, "doctor");
  expect((await doctor.request.get(address!)).status()).toBe(403);
  await doctor.goto("/app/settings/export");
  await expect(doctor.getByLabel("Your password")).toHaveCount(0);
});
