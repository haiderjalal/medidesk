"use server";

import { revalidatePath } from "next/cache";

import { addWalkIn, changeAppointmentStatus, listOpenSlots, rescheduleAppointment, updateQueueEntry } from "@/features/appointments/repositories/appointment.repository";
import { bookAppointmentSchema, changeStatusSchema, openSlotsSchema, queueStatusSchema, rescheduleSchema, walkInSchema } from "@/features/appointments/schemas/appointmentSchemas";
import { createBooking, type BookingResult } from "@/features/appointments/services/booking.service";
import { sendQueuedEmailsSoon } from "@/features/notifications/services/dispatch.service";
import { runAction } from "@/lib/actions";
import { requirePermission } from "@/lib/auth/guards";
import { enforceUserLimit } from "@/lib/security/userLimits";
import type { ActionResult } from "@/types/action";

/** Appointments appear on the dashboard, calendar, lists, queue and patient pages. */
const refreshSchedules = () => revalidatePath("/app", "layout");

export async function listOpenSlotsAction(input: unknown): Promise<ActionResult<string[]>> {
  return runAction("list_open_slots", openSlotsSchema, input, async (data) => {
    await requirePermission(data.clinicId, "appointments.read");
    return listOpenSlots(data);
  });
}

export async function bookAppointmentAction(input: unknown): Promise<ActionResult<BookingResult>> {
  return runAction("book_appointment", bookAppointmentSchema, input, async (data) => {
    const { userId } = await requirePermission(data.clinicId, "appointments.create");
    await enforceUserLimit("book_appointment", userId);
    const result = await createBooking(data);
    sendQueuedEmailsSoon();
    refreshSchedules();
    return result;
  });
}

export async function rescheduleAppointmentAction(input: unknown): Promise<ActionResult> {
  return runAction("reschedule_appointment", rescheduleSchema, input, async ({ clinicId, appointmentId, startsAt, reason }) => {
    await requirePermission(clinicId, "appointments.update");
    await rescheduleAppointment(clinicId, appointmentId, startsAt, reason);
    sendQueuedEmailsSoon();
    refreshSchedules();
    return undefined;
  });
}

export async function changeAppointmentStatusAction(input: unknown): Promise<ActionResult> {
  return runAction("change_appointment_status", changeStatusSchema, input, async ({ clinicId, appointmentId, status, reason }) => {
    await requirePermission(clinicId, "appointments.update");
    await changeAppointmentStatus(clinicId, appointmentId, status, reason);
    sendQueuedEmailsSoon();
    refreshSchedules();
    return undefined;
  });
}

export async function addWalkInAction(input: unknown): Promise<ActionResult<{ token: number }>> {
  return runAction("add_walk_in", walkInSchema, input, async (data) => {
    await requirePermission(data.clinicId, "queue.manage");
    const token = await addWalkIn(data);
    refreshSchedules();
    return { token };
  });
}

export async function updateQueueEntryAction(input: unknown): Promise<ActionResult> {
  return runAction("update_queue_entry", queueStatusSchema, input, async ({ clinicId, entryId, status }) => {
    await requirePermission(clinicId, "queue.manage");
    await updateQueueEntry(clinicId, entryId, status);
    refreshSchedules();
    return undefined;
  });
}
