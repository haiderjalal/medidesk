import { z } from "zod";

const reason = z.string().trim().min(5, "Please give a reason of at least 5 characters.").max(500);

export const clinicStatusSchema = z.object({ clinicId: z.uuid(), status: z.enum(["active", "suspended"]), reason });
export const extendSubscriptionSchema = z.object({
  clinicId: z.uuid(),
  expiresOn: z.iso.date("Please choose a date."),
  reason,
});
