import "server-only";

import { enforceRateLimit } from "@/lib/security/rateLimit";

/** Far above busy reception work, but low enough to stop a script copying a clinic's records. */
const LIMITS = {
  search_patients: { limit: 120, windowSeconds: 60 },
  reveal_identifier: { limit: 30, windowSeconds: 600 },
  upload_document: { limit: 60, windowSeconds: 600 },
  book_appointment: { limit: 60, windowSeconds: 600 },
  start_export: { limit: 5, windowSeconds: 3600 },
  invite_patient: { limit: 60, windowSeconds: 600 },
  book_my_appointment: { limit: 10, windowSeconds: 3600 },
  accept_portal_invitation: { limit: 15, windowSeconds: 3600 },
} as const;

/** Counts per person rather than per clinic, so one account cannot lock out its colleagues. */
export async function enforceUserLimit(action: keyof typeof LIMITS, userId: string): Promise<void> {
  await enforceRateLimit({ action, subject: userId, ...LIMITS[action] });
}
