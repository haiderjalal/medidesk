import "server-only";

import { unstable_cache } from "next/cache";

const ONE_HOUR = 3600;

/**
 * Remembers a list for every clinic. ONLY for reference data that is the same for all signed-in
 * users: never for anything that belongs to a clinic, a patient or an account.
 * Callers must have authorized the user, because a remembered answer skips Row Level Security.
 */
export function cacheReferenceList<T>(name: "medical-specialties" | "permissions", load: () => Promise<T>): Promise<T> {
  return unstable_cache(load, ["reference-list", name], { revalidate: ONE_HOUR })();
}
