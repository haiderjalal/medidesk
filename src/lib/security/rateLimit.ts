import "server-only";

import { createHmac } from "node:crypto";

import { headers } from "next/headers";

import { getEnv } from "@/lib/env";
import { AppError, fromDatabaseError } from "@/lib/errors";
import { createAdminClient } from "@/lib/supabase/admin";

interface Limit {
  action: string;
  /** Who is limited, for example an email address or user ID. Stored only as a keyed hash. */
  subject: string;
  limit: number;
  windowSeconds: number;
}

export async function enforceRateLimit({ action, subject, limit, windowSeconds }: Limit): Promise<void> {
  const keyHash = createHmac("sha256", getEnv().SUPABASE_SECRET_KEY).update(`${action}:${subject}`).digest("hex");
  const { data, error } = await createAdminClient().rpc("consume_rate_limit", {
    p_key_hash: keyHash,
    p_limit: limit,
    p_window_seconds: windowSeconds,
  });
  if (error) throw fromDatabaseError(error);
  if (data !== true) throw new AppError("RATE_LIMITED");
}

/** Vercel overwrites this header, so a client cannot forge it there. */
export async function getClientIp(): Promise<string> {
  const forwarded = (await headers()).get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || "unknown";
}
