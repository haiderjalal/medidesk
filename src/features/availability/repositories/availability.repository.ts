import "server-only";

import { z } from "zod";

import type { DoctorHoursInput, ExceptionInput, HoursRow } from "@/features/availability/schemas/availabilitySchemas";
import { addDays } from "@/lib/dates/calendar";
import { fromDatabaseError } from "@/lib/errors";
import { createUserClient } from "@/lib/supabase/server";

const hoursSchema = z.object({ weekday: z.number(), start_time: z.string(), end_time: z.string(), location_id: z.uuid().nullable() });
const exceptionRowSchema = z.object({
  id: z.uuid(),
  doctor_id: z.uuid().nullable(),
  kind: z.enum(["leave", "extra_hours", "holiday"]),
  starts_at: z.string(),
  ends_at: z.string(),
  note: z.string().nullable(),
});
export type AvailabilityException = z.infer<typeof exceptionRowSchema>;

export async function listDoctorHours(clinicId: string, doctorId: string): Promise<HoursRow[]> {
  const { data, error } = await (await createUserClient())
    .from("doctor_availability").select("weekday, start_time, end_time, location_id")
    .eq("clinic_id", clinicId).eq("doctor_id", doctorId).order("weekday").order("start_time");
  if (error) throw fromDatabaseError(error);
  return z.array(hoursSchema).parse(data).map((row) => ({
    weekday: row.weekday,
    start: row.start_time.slice(0, 5),
    end: row.end_time.startsWith("24") ? "00:00" : row.end_time.slice(0, 5),
    locationId: row.location_id,
  }));
}

export async function saveDoctorHours({ clinicId, doctorId, hours }: DoctorHoursInput): Promise<void> {
  const { error } = await (await createUserClient()).rpc("set_doctor_hours", {
    p_clinic_id: clinicId,
    p_doctor_id: doctorId,
    p_hours: hours.map(({ weekday, start, end, locationId }) => ({ weekday, start, end: end === "00:00" ? "24:00" : end, location_id: locationId })),
  });
  if (error) throw fromDatabaseError(error);
}

/** Current and future ones: the doctor's own, and clinic holidays. */
export async function listExceptions(clinicId: string, doctorId: string): Promise<AvailabilityException[]> {
  const { data, error } = await (await createUserClient())
    .from("availability_exceptions").select("id, doctor_id, kind, starts_at, ends_at, note")
    .eq("clinic_id", clinicId).eq("active", true).gt("ends_at", new Date().toISOString())
    .or(`doctor_id.is.null,doctor_id.eq.${z.uuid().parse(doctorId)}`).order("starts_at").limit(200);
  if (error) throw fromDatabaseError(error);
  return z.array(exceptionRowSchema).parse(data);
}

/** Returns how many booked appointments fall inside the closure. */
export async function addException(input: ExceptionInput): Promise<number> {
  const { data, error } = await (await createUserClient()).rpc("add_availability_exception", {
    p_clinic_id: input.clinicId,
    p_doctor_id: input.kind === "holiday" ? null : input.doctorId,
    p_kind: input.kind,
    p_starts: `${input.firstDay} ${input.allDay ? "00:00" : input.startTime}`,
    p_ends: input.allDay ? `${addDays(input.lastDay, 1)} 00:00` : `${input.lastDay} ${input.endTime}`,
    p_note: input.note,
  });
  if (error) throw fromDatabaseError(error);
  return z.number().parse(data);
}

export async function removeException(clinicId: string, exceptionId: string): Promise<void> {
  const { error } = await (await createUserClient()).rpc("remove_availability_exception", { p_clinic_id: clinicId, p_exception_id: exceptionId });
  if (error) throw fromDatabaseError(error);
}
