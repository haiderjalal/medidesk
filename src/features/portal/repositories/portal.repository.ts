import "server-only";

import { cache } from "react";
import { z } from "zod";

import { APPOINTMENT_STATUSES } from "@/features/appointments/status";
import { noteTemplateSchema, storedNoteSchema } from "@/features/consultations/schemas/consultationSchemas";
import { createSignedDocumentUrl } from "@/features/patients/repositories/document.repository";
import { RECORD_KINDS, RELATIONSHIPS, type AcceptPortalInput } from "@/features/portal/schemas/portalSchemas";
import { issuedSheetSchema } from "@/features/prescriptions/repositories/prescription.repository";
import { storedItemSchema } from "@/features/prescriptions/schemas/prescriptionSchemas";
import { toRange, type PageOf, type PageRequest } from "@/lib/paging";
import { normalizePhone } from "@/lib/phone";
import { callFunction } from "@/lib/supabase/rpc";

const relationship = z.enum(RELATIONSHIPS);
const invitationSchema = z.object({ clinic_name: z.string(), can_use_birth_date: z.boolean(), can_use_phone: z.boolean() });
export type PortalInvitation = z.infer<typeof invitationSchema>;

const linkSchema = z.object({ account_id: z.uuid(), clinic_name: z.string(), patient_name: z.string(), relationship });
export type PortalLink = z.infer<typeof linkSchema>;

const text = z.string().nullable();
const portalSchema = z.object({
  id: z.uuid(),
  relationship,
  clinic: z.object({ name: z.string(), slug: z.string(), phone: text, email: text, address: z.string(), timezone: z.string() }),
  patient: z.object({
    full_name: z.string(), patient_number: z.string(), gender: z.enum(["male", "female", "other", "unknown"]), date_of_birth: text,
    dob_is_estimated: z.boolean(), phone_e164: text, email: text, address: text, city: text,
  }),
});
export type Portal = z.infer<typeof portalSchema>;

const appointmentSchema = z.object({
  id: z.uuid(), starts_at: z.string(), ends_at: z.string(), status: z.enum(APPOINTMENT_STATUSES), doctor_name: z.string(), service_name: z.string(), total: z.number(),
});
export type PortalAppointment = z.infer<typeof appointmentSchema>;

const recordSchema = z.object({ kind: z.enum(RECORD_KINDS), id: z.uuid(), title: z.string(), detail: z.string(), happened_at: z.string() });
export type PortalRecord = z.infer<typeof recordSchema>;

const consultationSchema = z.object({ id: z.uuid(), started_at: z.string(), doctor_name: z.string(), version: z.number(), signed_at: z.string(), content: storedNoteSchema, template: noteTemplateSchema });
export type PortalConsultation = z.infer<typeof consultationSchema>;

const prescriptionSchema = z.object({
  id: z.uuid(), status: z.enum(["signed", "voided"]), number: z.string(), advice: z.string(), signed_at: z.string(), issued: issuedSheetSchema, items: z.array(storedItemSchema),
});
export type PortalPrescription = z.infer<typeof prescriptionSchema>;

const isId = (value: string) => z.uuid().safeParse(value).success;

export async function findPortalInvitation(token: string): Promise<PortalInvitation | null> {
  return z.array(invitationSchema).parse(await callFunction("get_portal_invitation", { p_token: token }))[0] ?? null;
}

/** Returns null when the birth date or phone does not match. The database counts the attempt. */
export async function acceptPortalInvitation({ token, dateOfBirth, phone }: AcceptPortalInput): Promise<string | null> {
  return z.uuid().nullable().parse(await callFunction("accept_portal_invitation", {
    p_token: token, p_date_of_birth: dateOfBirth || null, p_phone_e164: phone ? normalizePhone(phone) : null,
  }));
}

export const listMyPortals = cache(async (): Promise<PortalLink[]> => z.array(linkSchema).parse(await callFunction("list_my_portals")));

/** Fails with FORBIDDEN unless the signed-in person holds this portal account. */
export const getMyPortal = cache(async (accountId: string): Promise<Portal> => portalSchema.parse(await callFunction("get_my_portal", { p_account_id: accountId })));

export async function listMyAppointments(accountId: string, isUpcoming: boolean, request: PageRequest): Promise<PageOf<PortalAppointment>> {
  const items = z.array(appointmentSchema).parse(await callFunction("list_my_appointments", {
    p_account_id: accountId, p_upcoming: isUpcoming, p_limit: request.pageSize, p_offset: toRange(request)[0],
  }));
  return { items, total: items[0]?.total ?? 0 };
}

export async function listMyRecords(accountId: string): Promise<PortalRecord[]> {
  return z.array(recordSchema).parse(await callFunction("list_my_records", { p_account_id: accountId }));
}

/** The database records the view before it returns anything. */
export async function openMyConsultation(accountId: string, id: string): Promise<PortalConsultation | null> {
  return isId(id) ? consultationSchema.nullable().parse(await callFunction("open_my_consultation", { p_account_id: accountId, p_consultation_id: id })) : null;
}

export async function openMyPrescription(accountId: string, id: string): Promise<PortalPrescription | null> {
  return isId(id) ? prescriptionSchema.nullable().parse(await callFunction("open_my_prescription", { p_account_id: accountId, p_prescription_id: id })) : null;
}

export async function createMyDocumentLink(accountId: string, documentId: string): Promise<string> {
  return createSignedDocumentUrl(z.string().parse(await callFunction("open_my_document", { p_account_id: accountId, p_document_id: documentId })));
}
