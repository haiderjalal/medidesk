import "server-only";

import { fromDatabaseError } from "@/lib/errors";
import { createUserClient } from "@/lib/supabase/server";

/** Calls a database function as the signed-in user. Parse the answer before using it. */
export async function callFunction(name: string, args: Record<string, unknown> = {}): Promise<unknown> {
  const { data, error } = await (await createUserClient()).rpc(name, args);
  if (error) throw fromDatabaseError(error);
  return data as unknown;
}
