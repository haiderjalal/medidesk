import { z } from "zod";

import { PAYMENT_METHODS } from "@/features/billing/labels";
import { parseMoney } from "@/lib/money";

const reason = z.string().trim().min(5, "Please write at least 5 characters.").max(500);
/** Empty means no limit. */
const limit = z.string().trim().refine((value) => value === "" || (/^[0-9]{1,5}$/.test(value) && Number(value) >= 1 && Number(value) <= 10_000), "Enter a whole number, or leave it empty.");
const money = z.string().refine((value) => parseMoney(value) !== null, "Enter an amount, for example 5000.");

export const savePlanSchema = z.object({
  planId: z.uuid().nullable(),
  name: z.string().trim().min(2, "Give the plan a name.").max(80, "Use at most 80 characters."),
  /** Rupees as typed. */
  price: money,
  interval: z.enum(["trial", "month", "year"]),
  trialDays: z.string(),
  maxDoctors: limit,
  maxStaff: limit,
  active: z.boolean(),
}).superRefine(({ interval, price, trialDays, maxDoctors, maxStaff }, context) => {
  if (interval !== "trial" && parseMoney(price) === 0) context.addIssue({ code: "custom", path: ["price"], message: "Enter a price above 0." });
  if (interval === "trial" && !(/^[0-9]{1,2}$/.test(trialDays) && Number(trialDays) >= 1 && Number(trialDays) <= 90)) context.addIssue({ code: "custom", path: ["trialDays"], message: "Enter between 1 and 90 days." });
  if (maxDoctors && maxStaff && Number(maxDoctors) > Number(maxStaff)) context.addIssue({ code: "custom", path: ["maxStaff"], message: "Doctors are part of the team, so this cannot be less than the doctors." });
});
export type SavePlanInput = z.output<typeof savePlanSchema>;

export const setPlanSchema = z.object({
  clinicId: z.uuid(),
  planId: z.uuid("Please choose a plan."),
  expiresOn: z.iso.date("Please choose a date."),
  /** Chosen by the browser, so sending it twice records it once. */
  paymentId: z.uuid(),
  amount: money,
  method: z.enum(PAYMENT_METHODS),
  reference: z.string().trim().max(80),
  reason,
}).refine(({ amount, method, reference }) => method === "cash" || parseMoney(amount) === 0 || reference !== "", { path: ["reference"], message: "Enter the transaction number." });
export type SetPlanInput = z.output<typeof setPlanSchema>;

export const voidPaymentSchema = z.object({ paymentId: z.uuid(), reason });
