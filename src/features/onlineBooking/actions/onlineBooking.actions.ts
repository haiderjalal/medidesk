"use server";

import { revalidatePath } from "next/cache";

import { sendQueuedEmailsSoon } from "@/features/notifications/services/dispatch.service";
import { bookMyAppointment, confirmBookingRequest, declineBookingRequest, listMyOpenSlots, savePublicPage } from "@/features/onlineBooking/repositories/bookingRequest.repository";
import { insertBookingRequest, listPublicSlots } from "@/features/onlineBooking/repositories/publicClinic.repository";
import { confirmRequestSchema, declineRequestSchema, portalBookingSchema, portalSlotsSchema, publicPageSchema, publicSlotsSchema, requestBookingSchema } from "@/features/onlineBooking/schemas/onlineBookingSchemas";
import { runAction } from "@/lib/actions";
import { requirePermission, requireUser } from "@/lib/auth/guards";
import { enforceRateLimit, getClientIp } from "@/lib/security/rateLimit";
import { enforceUserLimit } from "@/lib/security/userLimits";
import type { ActionResult } from "@/types/action";

/** Many people can share one address on Pakistani mobile networks, so these limits are generous. */
export async function listPublicSlotsAction(input: unknown): Promise<ActionResult<string[]>> {
  return runAction("list_public_slots", publicSlotsSchema, input, async ({ clinicSlug, ...request }) => {
    await enforceRateLimit({ action: "public_slots", subject: await getClientIp(), limit: 120, windowSeconds: 60 });
    return listPublicSlots(clinicSlug, request);
  });
}

export async function requestBookingAction(input: unknown): Promise<ActionResult> {
  return runAction("request_booking", requestBookingSchema, input, async (data) => {
    await enforceRateLimit({ action: "request_booking", subject: await getClientIp(), limit: 10, windowSeconds: 3600 });
    // Answer a script as if it worked, so that it does not try another way.
    if (data.website) return undefined;
    await insertBookingRequest(data);
    return undefined;
  });
}

export async function listMySlotsAction(input: unknown): Promise<ActionResult<string[]>> {
  return runAction("list_my_slots", portalSlotsSchema, input, async ({ accountId, ...request }) => {
    await requireUser();
    return listMyOpenSlots(accountId, request);
  });
}

export async function bookMyAppointmentAction(input: unknown): Promise<ActionResult> {
  return runAction("book_my_appointment", portalBookingSchema, input, async (data) => {
    await enforceUserLimit("book_my_appointment", (await requireUser()).id);
    await bookMyAppointment(data);
    revalidatePath(`/portal/${data.accountId}`, "layout");
    return undefined;
  });
}

export async function savePublicPageAction(input: unknown): Promise<ActionResult> {
  return runAction("save_public_page", publicPageSchema, input, async (data) => {
    await requirePermission(data.clinicId, "clinic.settings.manage");
    await savePublicPage(data);
    revalidatePath("/app", "layout");
    return undefined;
  });
}

export async function confirmBookingRequestAction(input: unknown): Promise<ActionResult<{ appointmentId: string }>> {
  return runAction("confirm_booking_request", confirmRequestSchema, input, async ({ clinicId, requestId, patientId }) => {
    await requirePermission(clinicId, "appointments.create");
    const appointmentId = await confirmBookingRequest(clinicId, requestId, patientId);
    sendQueuedEmailsSoon();
    revalidatePath("/app", "layout");
    return { appointmentId };
  });
}

export async function declineBookingRequestAction(input: unknown): Promise<ActionResult> {
  return runAction("decline_booking_request", declineRequestSchema, input, async ({ clinicId, requestId, reason }) => {
    await requirePermission(clinicId, "appointments.update");
    await declineBookingRequest(clinicId, requestId, reason);
    revalidatePath("/app", "layout");
    return undefined;
  });
}
