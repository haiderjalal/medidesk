"use server";

import { revalidatePath } from "next/cache";

import { extendSubscription, setClinicStatus } from "@/features/platform-admin/repositories/platform.repository";
import { clinicStatusSchema, extendSubscriptionSchema } from "@/features/platform-admin/schemas/platformSchemas";
import { runAction } from "@/lib/actions";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import type { ActionResult } from "@/types/action";

export async function setClinicStatusAction(input: unknown): Promise<ActionResult> {
  return runAction("platform_set_clinic_status", clinicStatusSchema, input, async ({ clinicId, status, reason }) => {
    await requirePlatformAdmin();
    await setClinicStatus(clinicId, status, reason);
    revalidatePath("/platform", "layout");
    return undefined;
  });
}

export async function extendSubscriptionAction(input: unknown): Promise<ActionResult> {
  return runAction("platform_extend_subscription", extendSubscriptionSchema, input, async ({ clinicId, expiresOn, reason }) => {
    await requirePlatformAdmin();
    // Access lasts through the chosen day in Pakistan, which has no daylight saving time.
    await extendSubscription(clinicId, `${expiresOn}T23:59:59+05:00`, reason);
    revalidatePath("/platform", "layout");
    return undefined;
  });
}
