"use server";

import { revalidatePath } from "next/cache";

import { addException, removeException, saveDoctorHours } from "@/features/availability/repositories/availability.repository";
import { doctorHoursSchema, exceptionSchema, removeExceptionSchema } from "@/features/availability/schemas/availabilitySchemas";
import { runAction } from "@/lib/actions";
import { requireClinicMembership, requirePermission, requireUser } from "@/lib/auth/guards";
import type { ActionResult } from "@/types/action";

/** Doctors may manage their own schedule. The database checks the same rule. */
async function requireScheduleAccess(clinicId: string, doctorId: string): Promise<void> {
  const isOwn = (await requireUser()).id === doctorId;
  const clinic = await requireClinicMembership(clinicId);
  if (isOwn && clinic.permissions.has("availability.manage_own")) return;
  await requirePermission(clinicId, "availability.manage");
}

export async function saveDoctorHoursAction(input: unknown): Promise<ActionResult> {
  return runAction("save_doctor_hours", doctorHoursSchema, input, async (data) => {
    await requireScheduleAccess(data.clinicId, data.doctorId);
    await saveDoctorHours(data);
    revalidatePath("/app/availability");
    return undefined;
  });
}

export async function addExceptionAction(input: unknown): Promise<ActionResult<{ affected: number }>> {
  return runAction("add_availability_exception", exceptionSchema, input, async (data) => {
    if (data.kind === "holiday") await requirePermission(data.clinicId, "availability.manage");
    else await requireScheduleAccess(data.clinicId, data.doctorId);
    const affected = await addException(data);
    revalidatePath("/app/availability");
    return { affected };
  });
}

export async function removeExceptionAction(input: unknown): Promise<ActionResult> {
  return runAction("remove_availability_exception", removeExceptionSchema, input, async ({ clinicId, exceptionId }) => {
    // Whose it is decides who may remove it, which the database function checks.
    await requireClinicMembership(clinicId);
    await removeException(clinicId, exceptionId);
    revalidatePath("/app/availability");
    return undefined;
  });
}
