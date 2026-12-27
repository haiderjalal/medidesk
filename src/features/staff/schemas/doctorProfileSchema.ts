import { z } from "zod";

export const doctorProfileSchema = z.object({
  clinicId: z.uuid(),
  memberId: z.uuid(),
  active: z.boolean(),
  // A select has no empty UUID, so "" means not chosen.
  specialtyId: z.union([z.literal(""), z.uuid()]),
  registrationNumber: z.string().trim().max(60, "Use at most 60 characters."),
  qualifications: z.string().trim().max(300, "Use at most 300 characters."),
});

export type DoctorProfileInput = z.output<typeof doctorProfileSchema>;
