import "server-only";

import { z } from "zod";

import type { DoctorProfileInput } from "@/features/staff/schemas/doctorProfileSchema";
import { fromDatabaseError } from "@/lib/errors";
import { createUserClient } from "@/lib/supabase/server";

const doctorProfileRowSchema = z.object({
  specialty_id: z.uuid().nullable(),
  registration_number: z.string().nullable(),
  qualifications: z.string().nullable(),
  active: z.boolean(),
});
export type DoctorProfile = z.infer<typeof doctorProfileRowSchema>;

export async function getDoctorProfile(clinicId: string, userId: string): Promise<DoctorProfile | null> {
  const { data, error } = await (await createUserClient())
    .from("doctor_profiles")
    .select("specialty_id, registration_number, qualifications, active")
    .eq("clinic_id", clinicId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw fromDatabaseError(error);
  return data ? doctorProfileRowSchema.parse(data) : null;
}

export async function saveDoctorProfile(input: DoctorProfileInput): Promise<void> {
  const { error } = await (await createUserClient()).rpc("save_doctor_profile", {
    p_clinic_id: input.clinicId,
    p_member_id: input.memberId,
    p_specialty_id: input.specialtyId || null,
    p_registration_number: input.registrationNumber,
    p_qualifications: input.qualifications,
    p_active: input.active,
  });
  if (error) throw fromDatabaseError(error);
}
