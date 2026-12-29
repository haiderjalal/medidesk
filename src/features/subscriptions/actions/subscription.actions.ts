"use server";

import { revalidatePath } from "next/cache";

import { savePlan, setClinicPlan, voidSubscriptionPayment } from "@/features/subscriptions/repositories/subscription.repository";
import { savePlanSchema, setPlanSchema, voidPaymentSchema } from "@/features/subscriptions/schemas/planSchemas";
import { runAction } from "@/lib/actions";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import type { ActionResult } from "@/types/action";

export async function savePlanAction(input: unknown): Promise<ActionResult> {
  return runAction("platform_save_plan", savePlanSchema, input, async (data) => {
    await requirePlatformAdmin();
    await savePlan(data);
    revalidatePath("/platform", "layout");
    return undefined;
  });
}

export async function setPlanAction(input: unknown): Promise<ActionResult> {
  return runAction("platform_set_plan", setPlanSchema, input, async (data) => {
    await requirePlatformAdmin();
    // Access lasts through the chosen day in Pakistan, which has no daylight saving time.
    await setClinicPlan(data, `${data.expiresOn}T23:59:59+05:00`);
    revalidatePath("/platform", "layout");
    return undefined;
  });
}

export async function voidPaymentAction(input: unknown): Promise<ActionResult> {
  return runAction("platform_void_payment", voidPaymentSchema, input, async ({ paymentId, reason }) => {
    await requirePlatformAdmin();
    await voidSubscriptionPayment(paymentId, reason);
    revalidatePath("/platform", "layout");
    return undefined;
  });
}
