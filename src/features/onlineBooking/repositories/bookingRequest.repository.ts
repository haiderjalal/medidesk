import "server-only";

import { z } from "zod";

import { publicDoctorSchema, type PublicDoctor } from "@/features/onlineBooking/repositories/publicDoctor";
import type { PortalBookingInput, PublicPageInput, SlotRequest } from "@/features/onlineBooking/schemas/onlineBookingSchemas";
import { fromDatabaseError } from "@/lib/errors";
import { callFunction } from "@/lib/supabase/rpc";
import { createUserClient } from "@/lib/supabase/server";

const DAY_MS = 86_400_000;
/** Requests nobody answered stay visible this long, so staff can still call the person. */
const KEEP_MISSED_DAYS = 7;
const COLUMNS = "id, doctor_id, starts_at, full_name, phone_e164, status, created_at, services(name)";

const requestSchema = z.object({
  id: z.uuid(), doctor_id: z.uuid(), starts_at: z.string(), full_name: z.string(), phone_e164: z.string(),
  status: z.enum(["waiting", "confirmed", "declined"]), created_at: z.string(), services: z.object({ name: z.string() }).nullable(),
});
export type BookingRequest = z.infer<typeof requestSchema>;

const pendingSchema = z.object({ id: z.uuid(), doctor_id: z.uuid(), starts_at: z.string(), patients: z.object({ full_name: z.string() }).nullable(), services: z.object({ name: z.string() }).nullable() });
export type PendingAppointment = z.infer<typeof pendingSchema>;

export async function listWaitingRequests(clinicId: string): Promise<BookingRequest[]> {
  const { data, error } = await (await createUserClient())
    .from("booking_requests").select(COLUMNS).eq("clinic_id", clinicId).eq("status", "waiting")
    .gte("starts_at", new Date(Date.now() - KEEP_MISSED_DAYS * DAY_MS).toISOString()).order("starts_at").order("id").limit(500);
  if (error) throw fromDatabaseError(error);
  return z.array(requestSchema).parse(data);
}

/** Booked by patients in the portal and not confirmed yet. */
export async function listPendingAppointments(clinicId: string): Promise<PendingAppointment[]> {
  const { data, error } = await (await createUserClient())
    .from("appointments").select("id, doctor_id, starts_at, patients(full_name), services(name)").eq("clinic_id", clinicId).eq("status", "pending")
    .gte("starts_at", new Date(Date.now() - KEEP_MISSED_DAYS * DAY_MS).toISOString()).order("starts_at").order("id").limit(500);
  if (error) throw fromDatabaseError(error);
  return z.array(pendingSchema).parse(data);
}

export async function getBookingRequest(clinicId: string, id: string): Promise<BookingRequest | null> {
  if (!z.uuid().safeParse(id).success) return null;
  const { data, error } = await (await createUserClient()).from("booking_requests").select(COLUMNS).eq("clinic_id", clinicId).eq("id", id).maybeSingle();
  if (error) throw fromDatabaseError(error);
  return requestSchema.nullable().parse(data);
}

/** Returns the new appointment. */
export async function confirmBookingRequest(clinicId: string, requestId: string, patientId: string): Promise<string> {
  return z.uuid().parse(await callFunction("confirm_booking_request", { p_clinic_id: clinicId, p_request_id: requestId, p_patient_id: patientId }));
}

export async function declineBookingRequest(clinicId: string, requestId: string, reason: string): Promise<void> {
  await callFunction("decline_booking_request", { p_clinic_id: clinicId, p_request_id: requestId, p_reason: reason });
}

const pageSettingsSchema = z.object({ slug: z.string(), is_public: z.boolean(), online_booking: z.boolean() });

export async function getPublicPageSettings(clinicId: string): Promise<{ slug: string; isPublic: boolean; onlineBooking: boolean; doctorIds: string[] }> {
  const client = await createUserClient();
  const [clinic, doctors] = await Promise.all([
    client.from("clinics").select("slug, is_public, online_booking").eq("id", clinicId).single(),
    client.from("doctor_profiles").select("user_id").eq("clinic_id", clinicId).eq("is_public", true),
  ]);
  const error = clinic.error ?? doctors.error;
  if (error) throw fromDatabaseError(error);
  const settings = pageSettingsSchema.parse(clinic.data);
  return {
    slug: settings.slug, isPublic: settings.is_public, onlineBooking: settings.online_booking,
    doctorIds: z.array(z.object({ user_id: z.uuid() })).parse(doctors.data).map((doctor) => doctor.user_id),
  };
}

export async function savePublicPage({ clinicId, isPublic, onlineBooking, doctorIds }: PublicPageInput): Promise<void> {
  await callFunction("save_public_page", { p_clinic_id: clinicId, p_is_public: isPublic, p_online_booking: onlineBooking, p_doctor_ids: doctorIds });
}

/** Empty when the clinic does not take online bookings. */
export async function listMyBookingOptions(accountId: string): Promise<PublicDoctor[]> {
  const doctors = z.array(publicDoctorSchema).parse(await callFunction("get_my_booking_options", { p_account_id: accountId }));
  return doctors.filter(({ services }) => services.length > 0);
}

export async function listMyOpenSlots(accountId: string, { doctorId, serviceId, from }: SlotRequest): Promise<string[]> {
  return z.array(z.string()).parse(await callFunction("get_my_open_slots", { p_account_id: accountId, p_doctor_id: doctorId, p_service_id: serviceId, p_from: from }));
}

export async function bookMyAppointment(input: PortalBookingInput): Promise<void> {
  await callFunction("book_my_appointment", {
    p_account_id: input.accountId, p_doctor_id: input.doctorId, p_service_id: input.serviceId, p_starts_at: input.startsAt, p_key: input.requestKey,
  });
}
