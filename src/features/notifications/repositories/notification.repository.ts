import "server-only";

import { z } from "zod";

import { NOTIFICATION_KINDS } from "@/features/notifications/appointmentEmail";
import { fromDatabaseError } from "@/lib/errors";
import { readPage, toRange, type PageOf, type PageRequest } from "@/lib/paging";
import { callFunction } from "@/lib/supabase/rpc";
import { createUserClient } from "@/lib/supabase/server";

const COLUMNS = "id, appointment_id, kind, starts_at, sent_at, failed_at, error_code, created_at";
const notificationSchema = z.object({
  id: z.uuid(), appointment_id: z.uuid(), kind: z.enum(NOTIFICATION_KINDS), starts_at: z.string(),
  sent_at: z.string().nullable(), failed_at: z.string().nullable(), error_code: z.string().nullable(), created_at: z.string(),
});
export type AppointmentNotification = z.infer<typeof notificationSchema>;

export async function listNotifications(clinicId: string, request: PageRequest, appointmentId?: string): Promise<PageOf<AppointmentNotification>> {
  let query = (await createUserClient()).from("notifications").select(COLUMNS, { count: "exact" }).eq("clinic_id", clinicId);
  if (appointmentId) query = query.eq("appointment_id", appointmentId);
  return readPage(await query.order("created_at", { ascending: false }).order("id").range(...toRange(request)), (rows) => z.array(notificationSchema).parse(rows));
}

export async function getClinicSendsEmails(clinicId: string): Promise<boolean> {
  const { data, error } = await (await createUserClient()).from("clinics").select("send_emails").eq("id", clinicId).single();
  if (error) throw fromDatabaseError(error);
  return z.object({ send_emails: z.boolean() }).parse(data).send_emails;
}

export async function setClinicEmails(clinicId: string, enabled: boolean): Promise<void> {
  await callFunction("set_clinic_emails", { p_clinic_id: clinicId, p_enabled: enabled });
}

export async function setPatientEmails(clinicId: string, patientId: string, enabled: boolean): Promise<void> {
  await callFunction("set_patient_emails", { p_clinic_id: clinicId, p_patient_id: patientId, p_enabled: enabled });
}

export async function getMyEmails(accountId: string): Promise<boolean> {
  return z.boolean().parse(await callFunction("get_my_emails", { p_account_id: accountId }));
}

export async function setMyEmails(accountId: string, enabled: boolean): Promise<void> {
  await callFunction("set_my_emails", { p_account_id: accountId, p_enabled: enabled });
}
