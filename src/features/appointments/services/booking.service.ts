import "server-only";

import { bookAppointment, bookSeries } from "@/features/appointments/repositories/appointment.repository";
import type { BookAppointmentInput } from "@/features/appointments/schemas/appointmentSchemas";
import { fromDatabaseError } from "@/lib/errors";

export type BookingResult =
  | { kind: "single"; appointmentId: string }
  | { kind: "series"; occurrences: { startsAt: string; appointmentId: string | null; problem: string | null }[] };

/** A series books what it can. Each date that failed comes back with its own reason. */
export async function createBooking(input: BookAppointmentInput): Promise<BookingResult> {
  if (!input.repeat) return { kind: "single", appointmentId: await bookAppointment(input) };
  const occurrences = await bookSeries(input, input.repeat);
  return {
    kind: "series",
    occurrences: occurrences.map(({ occurrence_start, appointment_id, problem }) => ({
      startsAt: occurrence_start, appointmentId: appointment_id, problem: problem && fromDatabaseError({ message: problem }).message,
    })),
  };
}
