import { z } from "zod";

import { normalizePhone } from "@/lib/phone";

export const RELATIONSHIPS = ["self", "guardian"] as const;
export const RELATIONSHIP_LABELS: Record<(typeof RELATIONSHIPS)[number], string> = { self: "The patient", guardian: "Parent or guardian" };
export const RECORD_KINDS = ["consultation", "prescription", "document"] as const;
export type RecordKind = (typeof RECORD_KINDS)[number];

export const portalTokenSchema = z.object({ token: z.string().regex(/^[\w-]{43}$/) });
export const invitePatientSchema = z.object({ clinicId: z.uuid(), patientId: z.uuid(), relationship: z.enum(RELATIONSHIPS) });
export const portalInvitationSchema = z.object({ clinicId: z.uuid(), invitationId: z.uuid() });
export const portalAccountSchema = z.object({ clinicId: z.uuid(), accountId: z.uuid() });
export const shareRecordSchema = z.object({ clinicId: z.uuid(), kind: z.enum(RECORD_KINDS), recordId: z.uuid(), shared: z.boolean() });

export const acceptPortalSchema = portalTokenSchema.extend({ dateOfBirth: z.string(), phone: z.string().trim().max(30) }).superRefine(({ dateOfBirth, phone }, context) => {
  if (!dateOfBirth && !phone) context.addIssue({ code: "custom", path: ["dateOfBirth"], message: "Enter the birth date or the phone number." });
  if (dateOfBirth && !z.iso.date().safeParse(dateOfBirth).success) context.addIssue({ code: "custom", path: ["dateOfBirth"], message: "Enter a valid date." });
  if (phone && !normalizePhone(phone)) context.addIssue({ code: "custom", path: ["phone"], message: "Enter a valid phone number, such as 0300 1234567." });
});
export type AcceptPortalInput = z.output<typeof acceptPortalSchema>;
