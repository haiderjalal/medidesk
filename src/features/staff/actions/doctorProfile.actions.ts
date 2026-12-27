"use server";

import { revalidatePath } from "next/cache";

import { saveDoctorProfile } from "@/features/staff/repositories/doctorProfile.repository";
import { doctorProfileSchema } from "@/features/staff/schemas/doctorProfileSchema";
import { runAction } from "@/lib/actions";
import { requirePermission } from "@/lib/auth/guards";
import type { ActionResult } from "@/types/action";

export async function saveDoctorProfileAction(input: unknown): Promise<ActionResult> {
  return runAction("save_doctor_profile", doctorProfileSchema, input, async (data) => {
    await requirePermission(data.clinicId, "staff.manage");
    await saveDoctorProfile(data);
    revalidatePath("/app/staff", "layout");
    return undefined;
  });
}
