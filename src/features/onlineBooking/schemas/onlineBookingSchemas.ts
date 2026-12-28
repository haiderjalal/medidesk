import { z } from "zod";

import { normalizePhone } from "@/lib/phone";

const instant = z.iso.datetime({ offset: true });
const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(60);
const slotRequest = { doctorId: z.uuid(), serviceId: z.uuid(), from: z.iso.date() };
const choice = { doctorId: z.uuid(), serviceId: z.uuid(), startsAt: instant, requestKey: z.uuid() };

export const clinicSlugSchema = slug;
export const publicSlotsSchema = z.object({ clinicSlug: slug, ...slotRequest });
export const portalSlotsSchema = z.object({ accountId: z.uuid(), ...slotRequest });
export type SlotRequest = Omit<z.output<typeof publicSlotsSchema>, "clinicSlug">;

export const requestBookingSchema = z.object({
  clinicSlug: slug,
  ...choice,
  fullName: z.string().trim().min(2, "Please enter the patient's name.").max(120),
  phone: z.string().max(30).refine((value) => normalizePhone(value) !== null, "Please enter a valid phone number, for example 0300 1234567.").transform((value) => normalizePhone(value) ?? ""),
  /** Hidden from people. Only scripts fill it in. */
  website: z.string().max(200),
});
export type RequestBookingInput = z.output<typeof requestBookingSchema>;

export const portalBookingSchema = z.object({ accountId: z.uuid(), ...choice });
export type PortalBookingInput = z.output<typeof portalBookingSchema>;

export const publicPageSchema = z.object({ clinicId: z.uuid(), isPublic: z.boolean(), onlineBooking: z.boolean(), doctorIds: z.array(z.uuid()).max(200) })
  .refine(({ isPublic, onlineBooking, doctorIds }) => !(isPublic || onlineBooking) || doctorIds.length > 0, { path: ["doctorIds"], message: "Choose at least one doctor to show." });
export type PublicPageInput = z.output<typeof publicPageSchema>;

const requestReference = { clinicId: z.uuid(), requestId: z.uuid() };
export const confirmRequestSchema = z.object({ ...requestReference, patientId: z.uuid() });
export const declineRequestSchema = z.object({ ...requestReference, reason: z.string().trim().max(300) });
