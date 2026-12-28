import { createHash, timingSafeEqual } from "node:crypto";

import { NextResponse } from "next/server";

import { runReminderJob } from "@/features/notifications/services/dispatch.service";
import { getCronSecret, getEmailSettings } from "@/lib/env";
import { logger } from "@/lib/logger";

export const maxDuration = 60;

const digest = (value: string) => createHash("sha256").update(value).digest();

/** Vercel calls this once a day (vercel.json) and sends CRON_SECRET. Without that variable, nobody can. */
export async function GET(request: Request): Promise<NextResponse> {
  const secret = getCronSecret();
  if (!secret || !timingSafeEqual(digest(request.headers.get("authorization") ?? ""), digest(`Bearer ${secret}`))) {
    return NextResponse.json({ success: false, message: "Not allowed." }, { status: 401 });
  }
  if (!getEmailSettings()) return NextResponse.json({ success: true, message: "Emails are not set up.", data: { queued: 0, sent: 0 } });
  try {
    const data = await runReminderJob();
    logger.info("reminder_job_finished", data);
    return NextResponse.json({ success: true, data });
  } catch {
    logger.error("reminder_job_failed");
    return NextResponse.json({ success: false, message: "The job did not finish." }, { status: 500 });
  }
}
