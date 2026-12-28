"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { setDocumentArchived } from "@/features/patients/repositories/document.repository";
import { addAllergy, addHistoryEntry, addMedication, setMedicalStatus } from "@/features/patients/repositories/medical.repository";
import { allergySchema, documentSchema, historyEntrySchema, medicalStatusSchema, medicationSchema } from "@/features/patients/schemas/patientSchemas";
import { uploadDocument } from "@/features/patients/services/document.service";
import { runAction } from "@/lib/actions";
import { requirePermission } from "@/lib/auth/guards";
import { getToday } from "@/lib/dates/format";
import { enforceUserLimit } from "@/lib/security/userLimits";
import type { ActionResult } from "@/types/action";

const refreshHistory = (patientId: string) => revalidatePath(`/app/patients/${patientId}/history`);
const refreshDocuments = (patientId: string) => revalidatePath(`/app/patients/${patientId}/documents`);

export async function addHistoryEntryAction(input: unknown): Promise<ActionResult> {
  return runAction("add_history_entry", historyEntrySchema, input, async (data) => {
    await requirePermission(data.clinicId, "consultations.create");
    await addHistoryEntry(data);
    refreshHistory(data.patientId);
    return undefined;
  });
}

export async function addAllergyAction(input: unknown): Promise<ActionResult> {
  return runAction("add_allergy", allergySchema, input, async (data) => {
    await requirePermission(data.clinicId, "consultations.create");
    await addAllergy(data);
    refreshHistory(data.patientId);
    return undefined;
  });
}

export async function addMedicationAction(input: unknown): Promise<ActionResult> {
  return runAction("add_medication", medicationSchema, input, async (data) => {
    await requirePermission(data.clinicId, "consultations.create");
    await addMedication(data);
    refreshHistory(data.patientId);
    return undefined;
  });
}

export async function setMedicalStatusAction(input: unknown): Promise<ActionResult> {
  return runAction("set_medical_status", medicalStatusSchema, input, async (data) => {
    const clinic = await requirePermission(data.clinicId, "consultations.create");
    await setMedicalStatus(data, getToday(clinic.timezone));
    refreshHistory(data.patientId);
    return undefined;
  });
}

export async function uploadDocumentAction(form: FormData): Promise<ActionResult> {
  return runAction("upload_document", documentSchema, Object.fromEntries(form), async (data) => {
    const { userId } = await requirePermission(data.clinicId, "documents.create");
    await enforceUserLimit("upload_document", userId);
    await uploadDocument(data);
    refreshDocuments(data.patientId);
    return undefined;
  });
}

const archiveSchema = z.object({ clinicId: z.uuid(), patientId: z.uuid(), documentId: z.uuid(), archived: z.boolean() });

export async function setDocumentArchivedAction(input: unknown): Promise<ActionResult> {
  return runAction("archive_document", archiveSchema, input, async (data) => {
    await requirePermission(data.clinicId, "documents.create");
    await setDocumentArchived(data);
    refreshDocuments(data.patientId);
    return undefined;
  });
}
