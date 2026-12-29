import { describe, expect, it } from "vitest";

import { addInterval, describeLimits } from "@/features/subscriptions/plan";
import { savePlanSchema, setPlanSchema, type SavePlanInput } from "@/features/subscriptions/schemas/planSchemas";

const ID = "3f0c1a52-6d2b-4a57-9a38-0c5b9f5c7f11";
const plan: SavePlanInput = { planId: null, name: "Basic", price: "5000", interval: "month", trialDays: "", maxDoctors: "1", maxStaff: "3", active: true };
const payment = { clinicId: ID, planId: ID, expiresOn: "2027-01-31", paymentId: ID, amount: "5000", method: "bank_transfer", reference: "TX-1", reason: "January" };

describe("addInterval", () => {
  it.each([
    ["2026-12-29", "month", "2027-01-29"],
    ["2027-01-31", "month", "2027-02-28"],
    ["2028-02-29", "year", "2029-02-28"],
    ["2026-12-31", "year", "2027-12-31"],
  ] as const)("%s and one %s is %s", (day, interval, expected) => {
    expect(addInterval(day, interval)).toBe(expected);
  });
});

it("describes limits, including none", () => {
  expect(describeLimits({ max_doctors: 1, max_staff: 3 })).toBe("3 people in the team, 1 doctor");
  expect(describeLimits({})).toBe("any number of people in the team, any number of doctors");
});

describe("plans", () => {
  it("accept empty limits, and need a price unless they are the trial", () => {
    expect(savePlanSchema.safeParse({ ...plan, maxDoctors: "", maxStaff: "" }).success).toBe(true);
    expect(savePlanSchema.safeParse({ ...plan, price: "0" }).success).toBe(false);
    expect(savePlanSchema.safeParse({ ...plan, interval: "trial", price: "0", trialDays: "14" }).success).toBe(true);
    expect(savePlanSchema.safeParse({ ...plan, interval: "trial", price: "0" }).success).toBe(false);
  });

  it("refuse limits that contradict each other", () => {
    expect(savePlanSchema.safeParse({ ...plan, maxDoctors: "4" }).success).toBe(false);
    expect(savePlanSchema.safeParse({ ...plan, maxStaff: "0" }).success).toBe(false);
  });
});

it("a payment needs a transaction number unless it is cash or nothing was paid", () => {
  expect(setPlanSchema.safeParse(payment).success).toBe(true);
  expect(setPlanSchema.safeParse({ ...payment, reference: " " }).success).toBe(false);
  expect(setPlanSchema.safeParse({ ...payment, reference: "", method: "cash" }).success).toBe(true);
  expect(setPlanSchema.safeParse({ ...payment, reference: "", amount: "0" }).success).toBe(true);
});
