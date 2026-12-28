"use server";

import { revalidatePath } from "next/cache";

import {
  addConsent, addContact, addIdentifier, deactivateItem, revealIdentifier, searchPatients, setPatientStatus, updatePatient, type PatientSummary,
} from "@/features/patients/repositories/patient.repository";
import {
  consentSchema, contactSchema, identifierSchema, patientItemSchema, patientStatusSchema, registerPatientSchema, searchPatientsSchema, updatePatientSchema,
} from "@/features/patients/schemas/patientSchemas";
import { registerNewPatient, type RegistrationResult } from "@/features/patients/services/registration.service";
import { runAction } from "@/lib/actions";
import { requirePermission } from "@/lib/auth/guards";
import { enforceUserLimit } from "@/lib/security/userLimits";
import type { ActionResult } from "@/types/action";

const refreshPatient = (patientId: string) => revalidatePath(`/app/patients/${patientId}`, "layout");

/** A server action, so that names and numbers never appear in an address or a request log. */
export async function searchPatientsAction(input: unknown): Promise<ActionResult<{ patients: PatientSummary[]; total: number }>> {
  return runAction("search_patients", searchPatientsSchema, input, async (data) => {
    const { userId } = await requirePermission(data.clinicId, "patients.read");
    await enforceUserLimit("search_patients", userId);
    return searchPatients(data);
  });
}

export async function registerPatientAction(input: unknown): Promise<ActionResult<RegistrationResult>> {
  return runAction("register_patient", registerPatientSchema, input, async (data) => {
    await requirePermission(data.clinicId, "patients.create");
    const result = await registerNewPatient(data);
    if (result.status === "registered") revalidatePath("/app/patients");
    return result;
  });
}

export async function updatePatientAction(input: unknown): Promise<ActionResult> {
  return runAction("update_patient", updatePatientSchema, input, async (data) => {
    await requirePermission(data.clinicId, "patients.update");
    await updatePatient(data);
    refreshPatient(data.patientId);
    return undefined;
  });
}

export async function setPatientStatusAction(input: unknown): Promise<ActionResult> {
  return runAction("set_patient_status", patientStatusSchema, input, async ({ clinicId, patientId, status }) => {
    await requirePermission(clinicId, "patients.update");
    await setPatientStatus(clinicId, patientId, status);
    refreshPatient(patientId);
    return undefined;
  });
}

export async function addContactAction(input: unknown): Promise<ActionResult> {
  return runAction("add_patient_contact", contactSchema, input, async (data) => {
    await requirePermission(data.clinicId, "patients.update");
    await addContact(data);
    refreshPatient(data.patientId);
    return undefined;
  });
}

export async function removeContactAction(input: unknown): Promise<ActionResult> {
  return runAction("remove_patient_contact", patientItemSchema, input, async (data) => {
    await requirePermission(data.clinicId, "patients.update");
    await deactivateItem("patient_contacts", data);
    refreshPatient(data.patientId);
    return undefined;
  });
}

export async function addIdentifierAction(input: unknown): Promise<ActionResult> {
  return runAction("add_patient_identifier", identifierSchema, input, async (data) => {
    await requirePermission(data.clinicId, "patients.update");
    await addIdentifier(data);
    refreshPatient(data.patientId);
    return undefined;
  });
}

export async function removeIdentifierAction(input: unknown): Promise<ActionResult> {
  return runAction("remove_patient_identifier", patientItemSchema, input, async (data) => {
    await requirePermission(data.clinicId, "patients.update");
    await deactivateItem("patient_identifiers", data);
    refreshPatient(data.patientId);
    return undefined;
  });
}

export async function revealIdentifierAction(input: unknown): Promise<ActionResult<string>> {
  return runAction("reveal_patient_identifier", patientItemSchema, input, async ({ clinicId, itemId }) => {
    const { userId } = await requirePermission(clinicId, "patients.read");
    await enforceUserLimit("reveal_identifier", userId);
    return revealIdentifier(clinicId, itemId);
  });
}

export async function addConsentAction(input: unknown): Promise<ActionResult> {
  return runAction("add_patient_consent", consentSchema, input, async (data) => {
    await requirePermission(data.clinicId, "patients.update");
    await addConsent(data);
    refreshPatient(data.patientId);
    return undefined;
  });
}
