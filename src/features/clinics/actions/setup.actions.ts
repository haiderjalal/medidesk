"use server";

import { revalidatePath } from "next/cache";

import { saveLocation, setClinicSpecialties } from "@/features/clinics/repositories/setup.repository";
import { clinicSpecialtiesSchema, locationSchema } from "@/features/clinics/schemas/setupSchemas";
import { runAction } from "@/lib/actions";
import { requirePermission } from "@/lib/auth/guards";
import type { ActionResult } from "@/types/action";

export async function saveLocationAction(input: unknown): Promise<ActionResult> {
  return runAction("save_location", locationSchema, input, async (data) => {
    await requirePermission(data.clinicId, "clinic.settings.manage");
    await saveLocation(data);
    revalidatePath("/app/settings/locations");
    return undefined;
  });
}

export async function setClinicSpecialtiesAction(input: unknown): Promise<ActionResult> {
  return runAction("set_clinic_specialties", clinicSpecialtiesSchema, input, async ({ clinicId, specialtyIds }) => {
    await requirePermission(clinicId, "clinic.settings.manage");
    await setClinicSpecialties(clinicId, specialtyIds);
    revalidatePath("/app/specialties");
    return undefined;
  });
}
