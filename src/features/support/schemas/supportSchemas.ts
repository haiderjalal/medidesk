import { z } from "zod";

import { SUPPORT_CATEGORIES } from "@/features/support/labels";

const body = z.string().trim().min(1, "Please write a message.").max(4000, "Use at most 4,000 characters.");

export const createRequestSchema = z.object({
  clinicId: z.uuid(),
  /** Chosen by the browser, so sending it twice opens one request. */
  requestId: z.uuid(),
  category: z.enum(SUPPORT_CATEGORIES),
  subject: z.string().trim().min(3, "Please write a subject.").max(150, "Use at most 150 characters."),
  body,
});
export type CreateRequestInput = z.output<typeof createRequestSchema>;

export const requestReferenceSchema = z.object({ clinicId: z.uuid(), requestId: z.uuid() });
export const replySchema = requestReferenceSchema.extend({ body });
export const platformReplySchema = z.object({ requestId: z.uuid(), body, close: z.boolean() });

export const grantReferenceSchema = z.object({ clinicId: z.uuid(), grantId: z.uuid() });
export const decideAccessSchema = grantReferenceSchema.extend({ approve: z.boolean() });
export const requestAccessSchema = z.object({
  clinicId: z.uuid(),
  hours: z.enum(["1", "4", "24", "72"]),
  reason: z.string().trim().min(5, "Please give a reason of at least 5 characters.").max(500),
});
