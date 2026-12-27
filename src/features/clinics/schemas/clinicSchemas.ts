import { z } from "zod";

const optionalText = (max: number) => z.string().trim().max(max, `Use at most ${max} characters.`);

export const phoneSchema = z
  .string()
  .trim()
  .refine((value) => value === "" || /^\+?[0-9][0-9\s-]{6,18}$/.test(value), "Please enter a valid phone number.");

export const createClinicSchema = z.object({
  name: z.string().trim().min(2, "Please enter the clinic name.").max(120),
  slug: z
    .string()
    .min(3, "Use at least 3 characters.")
    .max(60, "Use at most 60 characters.")
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use lowercase letters, numbers and single hyphens."),
  phone: phoneSchema,
  city: optionalText(80),
  ownerIsDoctor: z.boolean(),
});

export const selectClinicSchema = z.object({ clinicId: z.uuid() });

export const clinicProfileSchema = z.object({
  clinicId: z.uuid(),
  name: z.string().trim().min(2, "Please enter the clinic name.").max(120),
  email: z.union([z.literal(""), z.email("Please enter a valid email address.").max(254)]),
  phone: phoneSchema,
  address: optionalText(300),
  city: optionalText(80),
  province: optionalText(80),
});

export type CreateClinicInput = z.output<typeof createClinicSchema>;
export type ClinicProfileInput = z.output<typeof clinicProfileSchema>;
