import "server-only";

import { z } from "zod";

import type { ExportKind } from "@/features/dataExport/exportFiles";
import { fromDatabaseError } from "@/lib/errors";
import { createAdminClient } from "@/lib/supabase/admin";
import { createUserClient } from "@/lib/supabase/server";

const pageSchema = z.array(z.object({
  at: z.string(),
  id: z.uuid(),
  cells: z.array(z.union([z.string(), z.number(), z.boolean(), z.null()])),
}));
export type ExportPage = z.infer<typeof pageSchema>;

/** Only call this once the password has been checked. */
export async function startExport(clinicId: string, userId: string): Promise<string> {
  const { data, error } = await createAdminClient().rpc("start_clinic_export", { p_clinic_id: clinicId, p_user_id: userId });
  if (error) throw fromDatabaseError(error);
  return z.uuid().parse(data);
}

/** Reads one file page by page as the owner, until a page is empty. */
export async function* readExport(clinicId: string, exportId: string, kind: ExportKind): AsyncGenerator<ExportPage, void> {
  const supabase = await createUserClient();
  let last: ExportPage[number] | undefined;
  while (true) {
    const { data, error } = await supabase.rpc("read_clinic_export", {
      p_clinic_id: clinicId, p_export_id: exportId, p_kind: kind, p_after_at: last?.at ?? null, p_after_id: last?.id ?? null,
    });
    if (error) throw fromDatabaseError(error);
    const page = pageSchema.parse(data);
    if (page.length === 0) return;
    yield page;
    last = page.at(-1);
  }
}
