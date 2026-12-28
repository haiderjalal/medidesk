import "server-only";

import { z } from "zod";

import { fromDatabaseError } from "@/lib/errors";
import { createUserClient } from "@/lib/supabase/server";

const entrySchema = z.object({
  id: z.uuid(),
  actor_id: z.uuid(),
  patient_id: z.uuid(),
  resource_type: z.enum(["medical_history", "identifier", "document", "consultation", "prescription", "intake_form"]),
  created_at: z.string(),
  /** Opened by the patient or their guardian, not by staff. */
  via_portal: z.boolean(),
  // Null when the reader may see the log but not patients.
  patients: z.object({ full_name: z.string() }).nullable(),
});
export type AccessEntry = z.infer<typeof entrySchema>;

export async function listAccessEntries(clinicId: string, page: number, pageSize: number): Promise<{ entries: AccessEntry[]; total: number }> {
  const from = (page - 1) * pageSize;
  const { data, error, count } = await (await createUserClient())
    .from("data_access_logs")
    .select("id, actor_id, patient_id, resource_type, created_at, via_portal, patients(full_name)", { count: "exact" })
    .eq("clinic_id", clinicId)
    .order("created_at", { ascending: false })
    .order("id")
    .range(from, from + pageSize - 1);
  // PostgREST reports a page past the end as an error.
  if (error?.code === "PGRST103") return { entries: [], total: 0 };
  if (error) throw fromDatabaseError(error);
  return { entries: z.array(entrySchema).parse(data), total: count ?? 0 };
}
