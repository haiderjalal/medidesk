import "server-only";

import { cache } from "react";
import { z } from "zod";

import type { ConsentInput, ContactInput, IdentifierInput, RegisterPatientInput, SearchPatientsInput, UpdatePatientInput } from "@/features/patients/schemas/patientSchemas";
import { AppError, fromDatabaseError } from "@/lib/errors";
import { readPage, toRange, type PageOf, type PageRequest } from "@/lib/paging";
import { startEarly } from "@/lib/startEarly";
import { createUserClient } from "@/lib/supabase/server";

const status = z.enum(["active", "archived", "deceased"]);
const gender = z.enum(["male", "female", "other", "unknown"]);

const patientSchema = z.object({
  id: z.uuid(),
  patient_number: z.string(),
  full_name: z.string(),
  gender,
  date_of_birth: z.string().nullable(),
  dob_is_estimated: z.boolean(),
  phone_e164: z.string().nullable(),
  email: z.string().nullable(),
  address: z.string().nullable(),
  city: z.string().nullable(),
  status,
  created_at: z.string(),
  wants_emails: z.boolean(),
});
export type Patient = z.infer<typeof patientSchema>;

const summarySchema = patientSchema.omit({ email: true, address: true, created_at: true, wants_emails: true });
export type PatientSummary = z.infer<typeof summarySchema>;

const duplicateSchema = z.object({
  id: z.uuid(),
  patient_number: z.string(),
  full_name: z.string(),
  date_of_birth: z.string().nullable(),
  phone_e164: z.string().nullable(),
  status,
  matched_on: z.enum(["cnic", "phone", "name"]),
});
export type DuplicateCandidate = z.infer<typeof duplicateSchema>;

const contactSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  relationship: z.string(),
  phone_e164: z.string(),
  is_emergency: z.boolean(),
  is_guardian: z.boolean(),
});
export type PatientContact = z.infer<typeof contactSchema>;

const identifierSchema = z.object({ id: z.uuid(), type: z.enum(["cnic", "b_form", "passport", "other"]), last_four: z.string() });
export type PatientIdentifier = z.infer<typeof identifierSchema>;

const consentSchema = z.object({
  id: z.uuid(),
  type: z.enum(["treatment", "data_use", "messages"]),
  version: z.string(),
  given: z.boolean(),
  method: z.enum(["verbal", "written", "digital"]),
  recorded_by: z.uuid(),
  created_at: z.string(),
});
export type PatientConsent = z.infer<typeof consentSchema>;

export const PATIENTS_PER_PAGE = 20;

export async function searchPatients(input: SearchPatientsInput): Promise<{ patients: PatientSummary[]; total: number }> {
  const { data, error } = await (await createUserClient()).rpc("search_patients", {
    p_clinic_id: input.clinicId,
    p_query: input.query,
    p_status: input.status,
    p_limit: PATIENTS_PER_PAGE,
    p_offset: (input.page - 1) * PATIENTS_PER_PAGE,
  });
  if (error) throw fromDatabaseError(error);
  // Every row repeats the total.
  const totals = z.array(z.object({ total: z.number() })).parse(data);
  return { patients: z.array(summarySchema).parse(data), total: totals[0]?.total ?? 0 };
}

/** Cached for one request, because the layout and the page both need it. */
export const getPatient = cache(async (clinicId: string, patientId: string): Promise<Patient | null> => {
  if (!z.uuid().safeParse(patientId).success) return null;
  const { data, error } = await (await createUserClient())
    .from("patients")
    .select("id, patient_number, full_name, gender, date_of_birth, dob_is_estimated, phone_e164, email, address, city, status, created_at, wants_emails")
    .eq("clinic_id", clinicId).eq("id", patientId).maybeSingle();
  if (error) throw fromDatabaseError(error);
  return data ? patientSchema.parse(data) : null;
});

/** Loads a patient's records while the patient is looked up. Null when there is no such patient. */
export async function getPatientWith<T>(clinicId: string, patientId: string, loadRecords: () => Promise<T>): Promise<{ patient: Patient; records: T } | null> {
  if (!z.uuid().safeParse(patientId).success) return null;
  const records = startEarly(loadRecords());
  const patient = await getPatient(clinicId, patientId);
  return patient ? { patient, records: await records } : null;
}

export async function findDuplicates(input: Pick<RegisterPatientInput, "clinicId" | "fullName" | "phone" | "cnic">): Promise<DuplicateCandidate[]> {
  const { data, error } = await (await createUserClient()).rpc("find_duplicate_patients", {
    p_clinic_id: input.clinicId,
    p_full_name: input.fullName,
    p_phone_e164: input.phone || null,
    p_cnic: input.cnic || null,
  });
  if (error) throw fromDatabaseError(error);
  return z.array(duplicateSchema).parse(data);
}

export async function registerPatient(input: RegisterPatientInput): Promise<string> {
  const { data, error } = await (await createUserClient()).rpc("register_patient", {
    p_clinic_id: input.clinicId,
    p_full_name: input.fullName,
    p_gender: input.gender,
    p_date_of_birth: input.dateOfBirth || null,
    p_dob_is_estimated: input.dateOfBirth !== "" && input.dobIsEstimated,
    p_phone_e164: input.phone,
    p_email: input.email,
    p_address: input.address,
    p_city: input.city,
    p_cnic: input.cnic,
  });
  if (error) throw fromDatabaseError(error);
  return z.uuid().parse(data);
}

/** RLS filters rather than fails, so no updated row means no permission. */
function assertChanged(rows: unknown[]): void {
  if (rows.length === 0) throw new AppError("FORBIDDEN");
}

export async function updatePatient(input: UpdatePatientInput): Promise<void> {
  const { data, error } = await (await createUserClient())
    .from("patients")
    .update({
      full_name: input.fullName,
      gender: input.gender,
      date_of_birth: input.dateOfBirth || null,
      dob_is_estimated: input.dateOfBirth !== "" && input.dobIsEstimated,
      phone_e164: input.phone || null,
      email: input.email || null,
      address: input.address || null,
      city: input.city || null,
    })
    .eq("clinic_id", input.clinicId).eq("id", input.patientId).select("id");
  if (error) throw fromDatabaseError(error);
  assertChanged(data);
}

export async function setPatientStatus(clinicId: string, patientId: string, newStatus: Patient["status"]): Promise<void> {
  const { data, error } = await (await createUserClient())
    .from("patients").update({ status: newStatus }).eq("clinic_id", clinicId).eq("id", patientId).select("id");
  if (error) throw fromDatabaseError(error);
  assertChanged(data);
}

export async function listContacts(clinicId: string, patientId: string): Promise<PatientContact[]> {
  const { data, error } = await (await createUserClient())
    .from("patient_contacts").select("id, name, relationship, phone_e164, is_emergency, is_guardian")
    .eq("clinic_id", clinicId).eq("patient_id", patientId).eq("active", true).order("created_at");
  if (error) throw fromDatabaseError(error);
  return z.array(contactSchema).parse(data);
}

export async function addContact(input: ContactInput): Promise<void> {
  const { error } = await (await createUserClient()).from("patient_contacts").insert({
    clinic_id: input.clinicId,
    patient_id: input.patientId,
    name: input.name,
    relationship: input.relationship,
    phone_e164: input.phone,
    is_emergency: input.isEmergency,
    is_guardian: input.isGuardian,
  });
  if (error) throw fromDatabaseError(error);
}

/** Contacts and ID numbers are switched off, never deleted. */
export async function deactivateItem(table: "patient_contacts" | "patient_identifiers", item: { clinicId: string; patientId: string; itemId: string }): Promise<void> {
  const { data, error } = await (await createUserClient())
    .from(table).update({ active: false }).eq("clinic_id", item.clinicId).eq("patient_id", item.patientId).eq("id", item.itemId).select("id");
  if (error) throw fromDatabaseError(error);
  assertChanged(data);
}

export async function listIdentifiers(clinicId: string, patientId: string): Promise<PatientIdentifier[]> {
  const { data, error } = await (await createUserClient())
    .from("patient_identifiers").select("id, type, last_four")
    .eq("clinic_id", clinicId).eq("patient_id", patientId).eq("active", true).order("created_at");
  if (error) throw fromDatabaseError(error);
  return z.array(identifierSchema).parse(data);
}

export async function addIdentifier(input: IdentifierInput): Promise<void> {
  const { error } = await (await createUserClient())
    .from("patient_identifiers").insert({ clinic_id: input.clinicId, patient_id: input.patientId, type: input.type, value: input.value });
  if (error?.code === "23505") throw new AppError("IDENTIFIER_TAKEN");
  if (error) throw fromDatabaseError(error);
}

export async function revealIdentifier(clinicId: string, identifierId: string): Promise<string> {
  const { data, error } = await (await createUserClient()).rpc("reveal_patient_identifier", { p_clinic_id: clinicId, p_identifier_id: identifierId });
  if (error) throw fromDatabaseError(error);
  return z.string().parse(data);
}

export async function listConsents(clinicId: string, patientId: string, request: PageRequest): Promise<PageOf<PatientConsent>> {
  const answer = await (await createUserClient())
    .from("patient_consents").select("id, type, version, given, method, recorded_by, created_at", { count: "exact" })
    .eq("clinic_id", clinicId).eq("patient_id", patientId)
    .order("created_at", { ascending: false }).order("id").range(...toRange(request));
  return readPage(answer, (rows) => z.array(consentSchema).parse(rows));
}

export async function addConsent(input: ConsentInput): Promise<void> {
  const { error } = await (await createUserClient()).from("patient_consents").insert({
    clinic_id: input.clinicId,
    patient_id: input.patientId,
    type: input.type,
    version: input.version,
    given: input.given === "yes",
    method: input.method,
  });
  if (error) throw fromDatabaseError(error);
}
