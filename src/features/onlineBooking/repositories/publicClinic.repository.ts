import "server-only";

import { cache } from "react";
import { z } from "zod";

import { publicDoctorSchema } from "@/features/onlineBooking/repositories/publicDoctor";
import type { RequestBookingInput, SlotRequest } from "@/features/onlineBooking/schemas/onlineBookingSchemas";
import { fromDatabaseError } from "@/lib/errors";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Visitors have no account, and the database gives anonymous keys no access. So the server asks for
 * them, through three functions that return only what a clinic chose to publish.
 */
async function callPublicFunction(name: "get_public_clinic" | "get_public_slots" | "request_booking", args: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await createAdminClient().rpc(name, args);
  if (error) throw fromDatabaseError(error);
  return data as unknown;
}

const clinicSchema = z.object({
  name: z.string(), slug: z.string(), phone: z.string().nullable(), email: z.string().nullable(), address: z.string(), timezone: z.string(),
  accepts_booking: z.boolean(), doctors: z.array(publicDoctorSchema),
});
export type PublicClinic = z.infer<typeof clinicSchema>;

export const getPublicClinic = cache(async (slug: string): Promise<PublicClinic | null> => clinicSchema.nullable().parse(await callPublicFunction("get_public_clinic", { p_slug: slug })));

export async function listPublicSlots(clinicSlug: string, { doctorId, serviceId, from }: SlotRequest): Promise<string[]> {
  return z.array(z.string()).parse(await callPublicFunction("get_public_slots", { p_slug: clinicSlug, p_doctor_id: doctorId, p_service_id: serviceId, p_from: from }));
}

export async function insertBookingRequest(input: RequestBookingInput): Promise<void> {
  await callPublicFunction("request_booking", {
    p_slug: input.clinicSlug, p_doctor_id: input.doctorId, p_service_id: input.serviceId, p_starts_at: input.startsAt,
    p_full_name: input.fullName, p_phone_e164: input.phone, p_key: input.requestKey,
  });
}
