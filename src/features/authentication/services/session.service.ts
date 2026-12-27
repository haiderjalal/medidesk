import "server-only";

import { cookies } from "next/headers";
import { z } from "zod";

import { buildActivityCookie } from "@/lib/auth/activity";
import { getEnv } from "@/lib/env";
import { AppError, fromDatabaseError } from "@/lib/errors";
import { createUserClient } from "@/lib/supabase/server";

const sessionSchema = z.object({
  id: z.uuid(),
  signed_in_at: z.string(),
  user_agent: z.string().nullable(),
  is_current: z.boolean(),
});
export type ActiveSession = z.infer<typeof sessionSchema>;

/** Call after every successful sign-in, and when the browser reports real input. */
export async function recordActivity(): Promise<void> {
  (await cookies()).set(buildActivityCookie(getEnv().SITE_URL));
}

export async function listSessions(): Promise<ActiveSession[]> {
  const { data, error } = await (await createUserClient()).rpc("list_my_sessions");
  if (error) throw fromDatabaseError(error);
  return z.array(sessionSchema).parse(data);
}

export async function signOutOtherSessions(): Promise<void> {
  const { error } = await (await createUserClient()).auth.signOut({ scope: "others" });
  if (error) throw new AppError("UNEXPECTED", { cause: error });
}
