"use server";

import { revalidatePath } from "next/cache";

import { createClinic, updateClinicProfile } from "@/features/clinics/repositories/clinic.repository";
import { clinicProfileSchema, createClinicSchema, selectClinicSchema } from "@/features/clinics/schemas/clinicSchemas";
import { activateClinic } from "@/features/clinics/services/activeClinic.service";
import { runAction } from "@/lib/actions";
import { requirePermission, requireUser } from "@/lib/auth/guards";
import { enforceRateLimit } from "@/lib/security/rateLimit";
import type { ActionResult } from "@/types/action";

export async function createClinicAction(input: unknown): Promise<ActionResult> {
  return runAction("create_clinic", createClinicSchema, input, async (data) => {
    const user = await requireUser();
    await enforceRateLimit({ action: "create_clinic", subject: user.id, limit: 10, windowSeconds: 24 * 60 * 60 });
    await activateClinic(user.id, await createClinic(data));
    return undefined;
  });
}

export async function selectClinicAction(input: unknown): Promise<ActionResult> {
  return runAction("select_clinic", selectClinicSchema, input, async ({ clinicId }) => {
    await activateClinic((await requireUser()).id, clinicId);
    revalidatePath("/app", "layout");
    return undefined;
  });
}

export async function updateClinicProfileAction(input: unknown): Promise<ActionResult> {
  return runAction("update_clinic_profile", clinicProfileSchema, input, async (data) => {
    await requirePermission(data.clinicId, "clinic.settings.manage");
    await updateClinicProfile(data);
    revalidatePath("/app", "layout");
    return undefined;
  });
}
