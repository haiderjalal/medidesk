"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { setClinicEmails, setMyEmails, setPatientEmails } from "@/features/notifications/repositories/notification.repository";
import { runAction } from "@/lib/actions";
import { requirePermission, requireUser } from "@/lib/auth/guards";
import type { ActionResult } from "@/types/action";

const clinicEmailsSchema = z.object({ clinicId: z.uuid(), enabled: z.boolean() });
const patientEmailsSchema = clinicEmailsSchema.extend({ patientId: z.uuid() });
const myEmailsSchema = z.object({ accountId: z.uuid(), enabled: z.boolean() });

export async function setClinicEmailsAction(input: unknown): Promise<ActionResult> {
  return runAction("set_clinic_emails", clinicEmailsSchema, input, async ({ clinicId, enabled }) => {
    await requirePermission(clinicId, "clinic.settings.manage");
    await setClinicEmails(clinicId, enabled);
    revalidatePath("/app/settings/notifications");
    return undefined;
  });
}

export async function setPatientEmailsAction(input: unknown): Promise<ActionResult> {
  return runAction("set_patient_emails", patientEmailsSchema, input, async ({ clinicId, patientId, enabled }) => {
    await requirePermission(clinicId, "patients.update");
    await setPatientEmails(clinicId, patientId, enabled);
    revalidatePath(`/app/patients/${patientId}`);
    return undefined;
  });
}

export async function setMyEmailsAction(input: unknown): Promise<ActionResult> {
  return runAction("set_my_emails", myEmailsSchema, input, async ({ accountId, enabled }) => {
    await requireUser();
    await setMyEmails(accountId, enabled);
    revalidatePath(`/portal/${accountId}`);
    return undefined;
  });
}
