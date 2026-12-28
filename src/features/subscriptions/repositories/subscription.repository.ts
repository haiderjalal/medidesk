import "server-only";

import { z } from "zod";

import { PAYMENT_METHODS } from "@/features/billing/labels";
import type { SavePlanInput, SetPlanInput } from "@/features/subscriptions/schemas/planSchemas";
import { fromDatabaseError } from "@/lib/errors";
import { parseMoney } from "@/lib/money";
import { toRange, type PageOf, type PageRequest } from "@/lib/paging";
import { callFunction } from "@/lib/supabase/rpc";
import { createUserClient } from "@/lib/supabase/server";

export const limitsSchema = z.object({ max_doctors: z.number().optional(), max_staff: z.number().optional() });
const interval = z.enum(["trial", "month", "year"]);
const method = z.enum(PAYMENT_METHODS);

const planSchema = z.object({ id: z.uuid(), name: z.string(), price_minor: z.number(), billing_interval: interval, trial_days: z.number().nullable(), limits: limitsSchema, active: z.boolean() });
export type Plan = z.infer<typeof planSchema>;

const clinicPlanSchema = z.object({
  plan_id: z.uuid(), name: z.string(), price_minor: z.number(), billing_interval: interval, limits: limitsSchema,
  status: z.string(), expires_at: z.string(), is_writable: z.boolean(), staff: z.number(), doctors: z.number(),
  payments: z.array(z.object({ id: z.uuid(), plan: z.string(), amount_minor: z.number(), method, reference: z.string(), paid_until: z.string(), created_at: z.string(), is_void: z.boolean() })),
});
export type ClinicPlan = z.infer<typeof clinicPlanSchema>;

const paymentSchema = z.object({
  id: z.uuid(), clinic_id: z.uuid(), clinic: z.string(), plan: z.string(), amount_minor: z.number(), method, reference: z.string(),
  paid_until: z.string(), created_at: z.string(), recorded_by: z.string(), void_reason: z.string().nullable(), total: z.number(),
});
export type SubscriptionPayment = z.infer<typeof paymentSchema>;

/** Every signed-in user may read plans. */
export async function listPlans(): Promise<Plan[]> {
  const { data, error } = await (await createUserClient())
    .from("subscription_plans").select("id, name, price_minor, billing_interval, trial_days, limits, active").order("active", { ascending: false }).order("price_minor").order("name");
  if (error) throw fromDatabaseError(error);
  return z.array(planSchema).parse(data);
}

/** Works after the subscription has lapsed. */
export async function getClinicPlan(clinicId: string): Promise<ClinicPlan | null> {
  return clinicPlanSchema.nullable().parse(await callFunction("get_clinic_plan", { p_clinic_id: clinicId }));
}

const toLimit = (value: string) => (value === "" ? null : Number(value));

export async function savePlan(input: SavePlanInput): Promise<void> {
  const isTrial = input.interval === "trial";
  await callFunction("platform_save_plan", {
    p_plan_id: input.planId, p_name: input.name, p_price_minor: isTrial ? 0 : parseMoney(input.price), p_interval: input.interval,
    p_trial_days: isTrial ? Number(input.trialDays) : null, p_max_doctors: toLimit(input.maxDoctors), p_max_staff: toLimit(input.maxStaff), p_active: isTrial || input.active,
  });
}

export async function setClinicPlan(input: SetPlanInput, expiresAt: string): Promise<void> {
  await callFunction("platform_set_plan", {
    p_clinic_id: input.clinicId, p_plan_id: input.planId, p_expires_at: expiresAt, p_payment_id: input.paymentId, p_amount_minor: parseMoney(input.amount),
    p_method: input.method, p_reference: input.reference, p_reason: input.reason,
  });
}

export async function voidSubscriptionPayment(paymentId: string, reason: string): Promise<void> {
  await callFunction("platform_void_payment", { p_payment_id: paymentId, p_reason: reason });
}

export async function listSubscriptionPayments(clinicId: string | null, request: PageRequest): Promise<PageOf<SubscriptionPayment>> {
  const items = z.array(paymentSchema).parse(await callFunction("platform_list_payments", { p_clinic_id: clinicId, p_limit: request.pageSize, p_offset: toRange(request)[0] }));
  return { items, total: items[0]?.total ?? 0 };
}
