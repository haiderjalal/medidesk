import "server-only";

import { z } from "zod";

import { noteTemplateSchema, storedNoteSchema, type NoteContent } from "@/features/consultations/schemas/consultationSchemas";
import { fromDatabaseError } from "@/lib/errors";
import { readPage, toRange, type PageOf, type PageRequest } from "@/lib/paging";
import { createUserClient } from "@/lib/supabase/server";

const status = z.enum(["open", "completed", "cancelled"]);
const prescriptionSummarySchema = z.object({
  id: z.uuid(),
  status: z.enum(["draft", "signed", "voided"]),
  number: z.string().nullable(),
  signed_at: z.string().nullable(),
  medicines: z.array(z.string()),
});
export type PrescriptionSummary = z.infer<typeof prescriptionSummarySchema>;

const versionSchema = z.object({ version: z.number(), content: storedNoteSchema, reason: z.string().nullable(), author_name: z.string(), created_at: z.string() });
export type NoteVersion = z.infer<typeof versionSchema>;

const consultationSchema = z.object({
  id: z.uuid(),
  patient_id: z.uuid(),
  doctor_id: z.uuid(),
  appointment_id: z.uuid().nullable(),
  status,
  started_at: z.string(),
  completed_at: z.string().nullable(),
  cancelled_reason: z.string().nullable(),
  revision: z.number(),
  template: noteTemplateSchema,
  draft: storedNoteSchema,
  /** Newest first. Empty until signed. */
  versions: z.array(versionSchema),
  prescriptions: z.array(prescriptionSummarySchema),
});
export type Consultation = z.infer<typeof consultationSchema>;

const visitSchema = z.object({
  id: z.uuid(),
  doctor_id: z.uuid(),
  status,
  started_at: z.string(),
  version: z.number().nullable(),
  chief_complaint: z.string(),
  diagnoses: storedNoteSchema.shape.diagnoses,
  prescriptions: z.array(prescriptionSummarySchema),
  total: z.number(),
});
export type PatientVisit = z.infer<typeof visitSchema>;

const listItemSchema = z.object({
  id: z.uuid(),
  doctor_id: z.uuid(),
  status,
  started_at: z.string(),
  // Null when the reader may see consultations but not patients.
  patients: z.object({ full_name: z.string(), patient_number: z.string() }).nullable(),
});
export type ConsultationListItem = z.infer<typeof listItemSchema>;

async function call(name: string, args: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await (await createUserClient()).rpc(name, args);
  if (error) throw fromDatabaseError(error);
  return data as unknown;
}

/** The database records the view before it returns anything. */
export async function openConsultation(clinicId: string, id: string): Promise<Consultation | null> {
  if (!z.uuid().safeParse(id).success) return null;
  return consultationSchema.nullable().parse(await call("open_consultation", { p_clinic_id: clinicId, p_consultation_id: id }));
}

export async function listPatientVisits(clinicId: string, patientId: string, request: PageRequest, exceptId: string | null = null): Promise<PageOf<PatientVisit>> {
  const items = z.array(visitSchema).parse(await call("list_patient_visits", {
    p_clinic_id: clinicId, p_patient_id: patientId, p_limit: request.pageSize, p_offset: toRange(request)[0], p_except: exceptId,
  }));
  return { items, total: items[0]?.total ?? 0 };
}

/** Who was seen and when, with nothing from the notes. */
export async function listConsultations(clinicId: string, filter: { doctorId?: string; unsignedOnly: boolean }, request: PageRequest): Promise<PageOf<ConsultationListItem>> {
  let query = (await createUserClient())
    .from("consultations").select("id, doctor_id, status, started_at, patients(full_name, patient_number)", { count: "exact" })
    .eq("clinic_id", clinicId).neq("status", "cancelled");
  if (filter.doctorId) query = query.eq("doctor_id", filter.doctorId);
  if (filter.unsignedOnly) query = query.eq("status", "open");
  return readPage(await query.order("started_at", { ascending: false }).order("id").range(...toRange(request)), (rows) => z.array(listItemSchema).parse(rows));
}

export async function startConsultation(input: { clinicId: string; patientId: string; appointmentId: string | null }): Promise<string> {
  return z.uuid().parse(await call("start_consultation", { p_clinic_id: input.clinicId, p_patient_id: input.patientId, p_appointment_id: input.appointmentId }));
}

export async function saveNote(input: { clinicId: string; consultationId: string; revision: number; content: NoteContent }): Promise<number> {
  return z.number().parse(await call("save_consultation_draft", {
    p_clinic_id: input.clinicId, p_consultation_id: input.consultationId, p_revision: input.revision, p_content: input.content,
  }));
}

export async function chooseTemplate(input: { clinicId: string; consultationId: string; revision: number; templateId: string }): Promise<void> {
  await call("set_consultation_template", { p_clinic_id: input.clinicId, p_consultation_id: input.consultationId, p_revision: input.revision, p_template_id: input.templateId });
}

export async function signNote(clinicId: string, id: string, revision: number): Promise<void> {
  await call("sign_clinical_note", { p_clinic_id: clinicId, p_consultation_id: id, p_revision: revision });
}

export async function amendNote(input: { clinicId: string; consultationId: string; version: number; content: NoteContent; reason: string }): Promise<void> {
  await call("amend_clinical_note", {
    p_clinic_id: input.clinicId, p_consultation_id: input.consultationId, p_version: input.version, p_content: input.content, p_reason: input.reason,
  });
}

export async function cancelConsultation(clinicId: string, id: string, reason: string): Promise<void> {
  await call("cancel_consultation", { p_clinic_id: clinicId, p_consultation_id: id, p_reason: reason });
}
