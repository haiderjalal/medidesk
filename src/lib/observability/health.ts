import "server-only";

import { logger } from "@/lib/logger";
import { createAdminClient } from "@/lib/supabase/admin";

const DEADLINE_MS = 5_000;
/** The address is public, so repeated calls must not each reach the database. */
const REMEMBER_MS = 15_000;

let last: { at: number; isHealthy: Promise<boolean> } | undefined;

async function askDatabase(): Promise<boolean> {
  try {
    const { data, error } = await createAdminClient().rpc("check_health").abortSignal(AbortSignal.timeout(DEADLINE_MS));
    if (error) logger.error("health_check_failed", { cause: error.code || "unreachable" });
    return data === true;
  } catch {
    logger.error("health_check_failed", { cause: "unreachable" });
    return false;
  }
}

export function isDatabaseHealthy(): Promise<boolean> {
  if (!last || Date.now() - last.at > REMEMBER_MS) last = { at: Date.now(), isHealthy: askDatabase() };
  return last.isHealthy;
}
