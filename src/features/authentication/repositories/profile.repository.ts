import "server-only";

import { z } from "zod";

import { fromDatabaseError } from "@/lib/errors";
import { createUserClient } from "@/lib/supabase/server";

export async function getFullName(userId: string): Promise<string> {
  const { data, error } = await (await createUserClient()).from("profiles").select("full_name").eq("id", userId).maybeSingle();
  if (error) throw fromDatabaseError(error);
  return data ? z.object({ full_name: z.string() }).parse(data).full_name : "";
}
