import { z } from "zod";

import { APPOINTMENT_STATUSES } from "@/features/appointments/status";

const instant = z.iso.datetime({ offset: true });

export const openSlotsSchema = z.object({
  clinicId: z.uuid(),
  doctorId: z.uuid(),
  serviceId: z.uuid(),
  from: z.iso.date(),
  /** When moving an appointment, its own time counts as free. */
  ignoreAppointmentId: z.uuid().nullable(),
});
export type OpenSlotsInput = z.output<typeof openSlotsSchema>;

export const bookAppointmentSchema = z.object({
  clinicId: z.uuid(),
  patientId: z.uuid(),
  doctorId: z.uuid(),
  serviceId: z.uuid(),
  startsAt: instant,
  note: z.string().trim().max(300),
  requestKey: z.uuid(),
  repeat: z.object({ everyWeeks: z.int().min(1).max(12), occurrences: z.int().min(2).max(26) }).nullable(),
});
export type BookAppointmentInput = z.output<typeof bookAppointmentSchema>;

const reference = { clinicId: z.uuid(), appointmentId: z.uuid() };
export const rescheduleSchema = z.object({ ...reference, startsAt: instant, reason: z.string().trim().max(300) });
export const changeStatusSchema = z.object({ ...reference, status: z.enum(APPOINTMENT_STATUSES), reason: z.string().trim().max(300) });
export const walkInSchema = z.object({ clinicId: z.uuid(), patientId: z.uuid(), doctorId: z.uuid(), isUrgent: z.boolean() });
export const queueStatusSchema = z.object({ clinicId: z.uuid(), entryId: z.uuid(), status: z.enum(["waiting", "called", "in_progress", "completed", "left"]) });
