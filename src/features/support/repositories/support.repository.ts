import "server-only";

import { z } from "zod";

import { limitsSchema } from "@/features/subscriptions/repositories/subscription.repository";
import { ACCESS_STATES, SUPPORT_CATEGORIES, SUPPORT_STATUSES } from "@/features/support/labels";
import type { CreateRequestInput } from "@/features/support/schemas/supportSchemas";
import { toRange, type PageOf, type PageRequest } from "@/lib/paging";
import { callFunction } from "@/lib/supabase/rpc";

const isId = (value: string) => z.uuid().safeParse(value).success;
const summary = { id: z.uuid(), category: z.enum(SUPPORT_CATEGORIES), subject: z.string(), status: z.enum(SUPPORT_STATUSES), updated_at: z.string() };

const requestSchema = z.object({ ...summary, created_at: z.string() });
export type SupportRequest = z.infer<typeof requestSchema>;

const platformRequestSchema = z.object({ ...summary, clinic_id: z.uuid(), clinic: z.string(), total: z.number() });
export type PlatformSupportRequest = z.infer<typeof platformRequestSchema>;

const threadSchema = z.object({
  ...summary, clinic_id: z.uuid(), clinic: z.string(), created_at: z.string(),
  messages: z.array(z.object({ id: z.uuid(), from_support: z.boolean(), author: z.string(), body: z.string(), created_at: z.string() })),
});
export type SupportThread = z.infer<typeof threadSchema>;

const accessSchema = z.object({
  id: z.uuid(), admin_name: z.string(), reason: z.string(), hours: z.number(), state: z.enum(ACCESS_STATES),
  requested_at: z.string(), expires_at: z.string().nullable(), ended_at: z.string().nullable(),
});
export type SupportAccess = z.infer<typeof accessSchema>;

const myAccessSchema = accessSchema.omit({ admin_name: true, ended_at: true });
export type MyAccess = z.infer<typeof myAccessSchema>;

const supportViewSchema = z.object({
  grant_id: z.uuid(), expires_at: z.string(), timezone: z.string(), online_booking: z.boolean(), send_emails: z.boolean(),
  locations: z.number(), services: z.number(), limits: limitsSchema.nullable(), staff_count: z.number(), doctor_count: z.number(),
  staff: z.array(z.object({ id: z.uuid(), name: z.string(), email: z.string().nullable(), role: z.string(), status: z.string(), is_doctor: z.boolean() })),
  counts: z.object({
    patients: z.number(), appointments_30_days: z.number(), consultations_30_days: z.number(), invoices_30_days: z.number(),
    documents: z.number(), document_bytes: z.number(), failed_emails_30_days: z.number(),
  }),
});
export type SupportView = z.infer<typeof supportViewSchema>;

// --- The clinic -----------------------------------------------------------------

export async function createSupportRequest({ clinicId, requestId, category, subject, body }: CreateRequestInput): Promise<void> {
  await callFunction("create_support_request", { p_clinic_id: clinicId, p_id: requestId, p_category: category, p_subject: subject, p_body: body });
}

export async function listSupportRequests(clinicId: string): Promise<SupportRequest[]> {
  return z.array(requestSchema).parse(await callFunction("list_support_requests", { p_clinic_id: clinicId }));
}

export async function openSupportRequest(clinicId: string, id: string): Promise<SupportThread | null> {
  return isId(id) ? threadSchema.nullable().parse(await callFunction("open_support_request", { p_clinic_id: clinicId, p_id: id })) : null;
}

export async function replySupportRequest(clinicId: string, id: string, body: string): Promise<void> {
  await callFunction("reply_support_request", { p_clinic_id: clinicId, p_id: id, p_body: body });
}

export async function closeSupportRequest(clinicId: string, id: string): Promise<void> {
  await callFunction("close_support_request", { p_clinic_id: clinicId, p_id: id });
}

export async function listSupportAccess(clinicId: string): Promise<SupportAccess[]> {
  return z.array(accessSchema).parse(await callFunction("list_support_access", { p_clinic_id: clinicId }));
}

export async function decideSupportAccess(clinicId: string, grantId: string, approve: boolean): Promise<void> {
  await callFunction("decide_support_access", { p_clinic_id: clinicId, p_grant_id: grantId, p_approve: approve });
}

export async function endSupportAccess(clinicId: string, grantId: string): Promise<void> {
  await callFunction("end_support_access", { p_clinic_id: clinicId, p_grant_id: grantId });
}

// --- MediDesk support -----------------------------------------------------------

export async function listPlatformSupport(openOnly: boolean, request: PageRequest): Promise<PageOf<PlatformSupportRequest>> {
  const items = z.array(platformRequestSchema).parse(await callFunction("platform_list_support", { p_open_only: openOnly, p_limit: request.pageSize, p_offset: toRange(request)[0] }));
  return { items, total: items[0]?.total ?? 0 };
}

export async function openPlatformSupport(id: string): Promise<SupportThread | null> {
  return isId(id) ? threadSchema.nullable().parse(await callFunction("platform_open_support", { p_id: id })) : null;
}

export async function replyAsSupport(id: string, body: string, close: boolean): Promise<void> {
  await callFunction("platform_reply_support", { p_id: id, p_body: body, p_close: close });
}

export async function requestSupportAccess(clinicId: string, reason: string, hours: number): Promise<void> {
  await callFunction("platform_request_access", { p_clinic_id: clinicId, p_reason: reason, p_hours: hours });
}

export async function getMyAccess(clinicId: string): Promise<MyAccess | null> {
  return myAccessSchema.nullable().parse(await callFunction("platform_my_access", { p_clinic_id: clinicId }));
}

export async function endMyAccess(grantId: string): Promise<void> {
  await callFunction("platform_end_access", { p_grant_id: grantId });
}

/** The database refuses without a running approval, and writes each look to the clinic's audit log. */
export async function viewClinicAsSupport(clinicId: string): Promise<SupportView> {
  return supportViewSchema.parse(await callFunction("platform_view_clinic", { p_clinic_id: clinicId }));
}
