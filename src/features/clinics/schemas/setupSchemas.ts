import { z } from "zod";

import { phoneSchema } from "@/features/clinics/schemas/clinicSchemas";

export const locationSchema = z.object({
  clinicId: z.uuid(),
  locationId: z.uuid().nullable(),
  name: z.string().trim().min(1, "Please enter a name.").max(120),
  address: z.string().trim().max(300, "Use at most 300 characters."),
  phone: phoneSchema,
  active: z.boolean(),
});

export const clinicSpecialtiesSchema = z.object({
  clinicId: z.uuid(),
  specialtyIds: z.array(z.uuid()).max(100),
});

export type LocationInput = z.output<typeof locationSchema>;
export type ClinicSpecialtiesInput = z.output<typeof clinicSpecialtiesSchema>;
