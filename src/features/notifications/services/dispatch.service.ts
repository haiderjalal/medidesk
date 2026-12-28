import "server-only";

import { after } from "next/server";

import { writeAppointmentEmail } from "@/features/notifications/appointmentEmail";
import { claimNotifications, finishNotification, queueReminders, type ClaimedNotification } from "@/features/notifications/repositories/outbox.repository";
import { sendEmail, type SendResult } from "@/lib/email/resend";
import { getEmailSettings, getEnv } from "@/lib/env";
import { logger } from "@/lib/logger";

/** Few at a time, which stays under Resend's 10 requests per second. */
const BATCH = 5;
const AFTER_ACTION_LIMIT = 10;
/** The daily job stops here and leaves the rest for the next run or action. */
const JOB_TIME_MS = 40_000;

async function deliver(message: ClaimedNotification): Promise<SendResult> {
  const site = getEnv().SITE_URL;
  const link = message.has_portal ? new URL("/portal", site) : message.clinic_slug ? new URL(`/clinics/${message.clinic_slug}`, site) : null;
  const content = writeAppointmentEmail({ kind: message.kind, startsAt: message.starts_at, timezone: message.timezone, clinicName: message.clinic_name, link: link?.toString() ?? null });
  const result = await sendEmail({ ...content, to: message.email, fromName: message.clinic_name, replyTo: message.clinic_email, idempotencyKey: `appointment/${message.id}` });
  await finishNotification(message.id, result.sent ? null : result.errorCode, result.sent || result.canRetry);
  if (!result.sent) logger.warn("email_not_sent", { notification: message.id, code: result.errorCode });
  return result;
}

/** Sends what is due and returns how many went out. One failure never stops the others in its batch. */
export async function dispatchNotifications({ limit, timeMs }: { limit: number; timeMs: number }): Promise<number> {
  const deadline = Date.now() + timeMs;
  let handled = 0;
  let sent = 0;
  while (handled < limit && Date.now() < deadline) {
    const messages = await claimNotifications(Math.min(BATCH, limit - handled));
    if (messages.length === 0) break;
    const results = await Promise.allSettled(messages.map(deliver));
    handled += messages.length;
    sent += results.filter((result) => result.status === "fulfilled" && result.value.sent).length;
    // With a wrong key or a used-up limit, every other message would only lose one of its attempts.
    if (results.some((result) => result.status === "rejected" || (!result.value.sent && result.value.affectsAll))) break;
  }
  return sent;
}

/** Call after changing an appointment. Runs once the answer is on its way, and can never undo the change. */
export function sendQueuedEmailsSoon(): void {
  if (!getEmailSettings()) return;
  after(async () => {
    try {
      await dispatchNotifications({ limit: AFTER_ACTION_LIMIT, timeMs: 15_000 });
    } catch {
      logger.error("email_dispatch_failed");
    }
  });
}

export async function runReminderJob(): Promise<{ queued: number; sent: number }> {
  const queued = await queueReminders();
  return { queued, sent: await dispatchNotifications({ limit: 1000, timeMs: JOB_TIME_MS }) };
}
