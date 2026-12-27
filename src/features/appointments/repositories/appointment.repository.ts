import "server-only";

import { z } from "zod";

import type { BookAppointmentInput, OpenSlotsInput } from "@/features/appointments/schemas/appointmentSchemas";
import { APPOINTMENT_STATUSES, type AppointmentStatus, type QueueStatus } from "@/features/appointments/status";
import { fromDatabaseError } from "@/lib/errors";
import { readPage, toRange, type PageOf, type PageRequest } from "@/lib/paging";
import { createUserClient } from "@/lib/supabase/server";

const SLOT_DAYS = 7;
/** Supabase returns at most this many rows per request, without saying so. */
const ROWS_PER_REQUEST = 1000;
const MAX_REQUESTS = 10;

const COLUMNS = "id, doctor_id, service_id, location_id, starts_at, ends_at, status, note, cancelled_reason, recurrence_group_id, patients(id, full_name, patient_number, phone_e164), services(name)";

const appointmentSchema = z.object({
  id: z.uuid(),
  doctor_id: z.uuid(),
  service_id: z.uuid(),
  location_id: z.uuid().nullable(),
  starts_at: z.string(),
  ends_at: z.string(),
  status: z.enum(APPOINTMENT_STATUSES),
  note: z.string().nullable(),
  cancelled_reason: z.string().nullable(),
  recurrence_group_id: z.uuid().nullable(),
  // Null when the reader may see the schedule but not patients.
  patients: z.object({ id: z.uuid(), full_name: z.string(), patient_number: z.string(), phone_e164: z.string().nullable() }).nullable(),
  services: z.object({ name: z.string() }).nullable(),
});
export type Appointment = z.infer<typeof appointmentSchema>;

const historySchema = z.object({
  id: z.uuid(),
  old_status: z.enum(APPOINTMENT_STATUSES).nullable(),
  new_status: z.enum(APPOINTMENT_STATUSES),
  old_starts_at: z.string().nullable(),
  new_starts_at: z.string(),
  reason: z.string().nullable(),
  actor_id: z.uuid(),
  created_at: z.string(),
});
export type AppointmentHistoryEntry = z.infer<typeof historySchema>;

const queueSchema = z.object({
  id: z.uuid(),
  doctor_id: z.uuid(),
  appointment_id: z.uuid().nullable(),
  token_number: z.number(),
  is_urgent: z.boolean(),
  status: z.enum(["waiting", "called", "in_progress", "completed", "left"]),
  created_at: z.string(),
  patients: z.object({ id: z.uuid(), full_name: z.string(), patient_number: z.string() }).nullable(),
  appointments: z.object({ starts_at: z.string() }).nullable(),
});
export type QueueEntry = z.infer<typeof queueSchema>;

const slotSchema = z.object({ slot_start: z.string(), slot_end: z.string() });
const occurrenceSchema = z.object({ occurrence_start: z.string(), appointment_id: z.uuid().nullable(), problem: z.string().nullable() });
export type SeriesOccurrence = z.infer<typeof occurrenceSchema>;

/** Everything starting in [from, to), earliest first. */
export async function listAppointments(clinicId: string, range: { from: string; to: string; doctorId?: string }): Promise<Appointment[]> {
  const supabase = await createUserClient();
  const appointments: Appointment[] = [];
  for (let request = 0; request < MAX_REQUESTS; request += 1) {
    let query = supabase.from("appointments").select(COLUMNS).eq("clinic_id", clinicId).gte("starts_at", range.from).lt("starts_at", range.to);
    if (range.doctorId) query = query.eq("doctor_id", range.doctorId);
    const { data, error } = await query.order("starts_at").order("id").range(request * ROWS_PER_REQUEST, (request + 1) * ROWS_PER_REQUEST - 1);
    if (error?.code === "PGRST103") break;
    if (error) throw fromDatabaseError(error);
    appointments.push(...z.array(appointmentSchema).parse(data));
    if (data.length < ROWS_PER_REQUEST) break;
  }
  return appointments;
}

export async function listPatientAppointments(clinicId: string, patientId: string, request: PageRequest): Promise<PageOf<Appointment>> {
  const answer = await (await createUserClient())
    .from("appointments").select(COLUMNS, { count: "exact" }).eq("clinic_id", clinicId).eq("patient_id", patientId)
    .order("starts_at", { ascending: false }).order("id").range(...toRange(request));
  return readPage(answer, (rows) => z.array(appointmentSchema).parse(rows));
}

export async function getAppointment(clinicId: string, id: string): Promise<{ appointment: Appointment; history: AppointmentHistoryEntry[] } | null> {
  if (!z.uuid().safeParse(id).success) return null;
  const supabase = await createUserClient();
  const [appointment, history] = await Promise.all([
    supabase.from("appointments").select(COLUMNS).eq("clinic_id", clinicId).eq("id", id).maybeSingle(),
    supabase.from("appointment_status_history").select("id, old_status, new_status, old_starts_at, new_starts_at, reason, actor_id, created_at")
      .eq("clinic_id", clinicId).eq("appointment_id", id).order("created_at"),
  ]);
  if (appointment.error) throw fromDatabaseError(appointment.error);
  if (history.error) throw fromDatabaseError(history.error);
  return appointment.data ? { appointment: appointmentSchema.parse(appointment.data), history: z.array(historySchema).parse(history.data) } : null;
}

export async function listOpenSlots(input: OpenSlotsInput): Promise<string[]> {
  const { data, error } = await (await createUserClient()).rpc("get_open_slots", {
    p_clinic_id: input.clinicId,
    p_doctor_id: input.doctorId,
    p_service_id: input.serviceId,
    p_from: input.from,
    p_days: SLOT_DAYS,
    p_ignore_appointment_id: input.ignoreAppointmentId,
  });
  if (error) throw fromDatabaseError(error);
  return z.array(slotSchema).parse(data).map((slot) => slot.slot_start);
}

function toBookingArguments(input: BookAppointmentInput) {
  return {
    p_clinic_id: input.clinicId, p_patient_id: input.patientId, p_doctor_id: input.doctorId, p_service_id: input.serviceId,
    p_starts_at: input.startsAt, p_note: input.note, p_key: input.requestKey,
  };
}

export async function bookAppointment(input: BookAppointmentInput): Promise<string> {
  const { data, error } = await (await createUserClient()).rpc("book_appointment", toBookingArguments(input));
  if (error) throw fromDatabaseError(error);
  return z.uuid().parse(data);
}

export async function bookSeries(input: BookAppointmentInput, repeat: NonNullable<BookAppointmentInput["repeat"]>): Promise<SeriesOccurrence[]> {
  const { data, error } = await (await createUserClient())
    .rpc("book_appointment_series", { ...toBookingArguments(input), p_every_weeks: repeat.everyWeeks, p_occurrences: repeat.occurrences });
  if (error) throw fromDatabaseError(error);
  return z.array(occurrenceSchema).parse(data);
}

async function callVoid(name: string, args: Record<string, unknown>): Promise<void> {
  const { error } = await (await createUserClient()).rpc(name, args);
  if (error) throw fromDatabaseError(error);
}

export function rescheduleAppointment(clinicId: string, id: string, startsAt: string, reason: string): Promise<void> {
  return callVoid("reschedule_appointment", { p_clinic_id: clinicId, p_appointment_id: id, p_starts_at: startsAt, p_reason: reason });
}

export function changeAppointmentStatus(clinicId: string, id: string, status: AppointmentStatus, reason: string): Promise<void> {
  return callVoid("change_appointment_status", { p_clinic_id: clinicId, p_appointment_id: id, p_status: status, p_reason: reason });
}

export function updateQueueEntry(clinicId: string, id: string, status: QueueStatus): Promise<void> {
  return callVoid("update_queue_entry", { p_clinic_id: clinicId, p_entry_id: id, p_status: status });
}

/** Returns the token number. */
export async function addWalkIn(input: { clinicId: string; patientId: string; doctorId: string; isUrgent: boolean }): Promise<number> {
  const { data, error } = await (await createUserClient())
    .rpc("add_walk_in", { p_clinic_id: input.clinicId, p_patient_id: input.patientId, p_doctor_id: input.doctorId, p_is_urgent: input.isUrgent });
  if (error) throw fromDatabaseError(error);
  return z.number().parse(data);
}

export async function listQueue(clinicId: string, day: string): Promise<QueueEntry[]> {
  const { data, error } = await (await createUserClient())
    .from("waiting_queue").select("id, doctor_id, appointment_id, token_number, is_urgent, status, created_at, patients(id, full_name, patient_number), appointments(starts_at)")
    .eq("clinic_id", clinicId).eq("service_date", day).order("token_number").limit(ROWS_PER_REQUEST);
  if (error) throw fromDatabaseError(error);
  return z.array(queueSchema).parse(data);
}
