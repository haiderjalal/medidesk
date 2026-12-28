import "server-only";

import { z } from "zod";

import { NOTIFICATION_KINDS } from "@/features/notifications/appointmentEmail";
import { fromDatabaseError } from "@/lib/errors";
import { createAdminClient } from "@/lib/supabase/admin";

/** The reminder job runs without a signed-in user, so only the server may call these three functions. */
async function callOutbox(name: "queue_appointment_reminders" | "claim_notifications" | "finish_notification", args: Record<string, unknown> = {}): Promise<unknown> {
  const { data, error } = await createAdminClient().rpc(name, args);
  if (error) throw fromDatabaseError(error);
  return data as unknown;
}

const claimedSchema = z.object({
  id: z.uuid(), kind: z.enum(NOTIFICATION_KINDS), starts_at: z.string(), timezone: z.string(), email: z.string(),
  clinic_name: z.string(), clinic_email: z.string().nullable(), clinic_slug: z.string().nullable(), has_portal: z.boolean(),
});
export type ClaimedNotification = z.infer<typeof claimedSchema>;

export async function queueReminders(): Promise<number> {
  return z.number().parse(await callOutbox("queue_appointment_reminders"));
}

export async function claimNotifications(limit: number): Promise<ClaimedNotification[]> {
  return z.array(claimedSchema).parse(await callOutbox("claim_notifications", { p_limit: limit }));
}

export async function finishNotification(id: string, errorCode: string | null, canRetry: boolean): Promise<void> {
  await callOutbox("finish_notification", { p_id: id, p_error_code: errorCode, p_can_retry: canRetry });
}
