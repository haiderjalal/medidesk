import { z } from "zod";

import { EXPORT_KINDS } from "@/features/dataExport/exportFiles";
import { streamExportFile } from "@/features/dataExport/services/export.service";
import { getActiveClinic, requireClinicOwner } from "@/lib/auth/guards";
import { AppError } from "@/lib/errors";
import { logger } from "@/lib/logger";

export const maxDuration = 300;

const paramsSchema = z.object({ exportId: z.uuid(), kind: z.enum(EXPORT_KINDS) });
const STATUS: Partial<Record<string, number>> = { UNAUTHENTICATED: 401, SECOND_STEP_REQUIRED: 403, FORBIDDEN: 403, EXPORT_EXPIRED: 410, EXPORT_NOT_FOUND: 404, UNAVAILABLE: 503, UNEXPECTED: 500 };

/** Downloads one file of an export the owner has just opened with their password. */
export async function GET(_request: Request, { params }: { params: Promise<{ exportId: string; kind: string }> }): Promise<Response> {
  try {
    const parsed = paramsSchema.safeParse(await params);
    if (!parsed.success) throw new AppError("EXPORT_NOT_FOUND");
    const active = await getActiveClinic();
    if (!active) throw new AppError("UNAUTHENTICATED");
    const clinic = await requireClinicOwner(active.id);
    const body = await streamExportFile(clinic.id, parsed.data.exportId, parsed.data.kind);
    return new Response(body, {
      headers: { "Cache-Control": "private, no-store", "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${clinic.slug}-${parsed.data.kind}.csv"` },
    });
  } catch (error) {
    const appError = error instanceof AppError ? error : new AppError("UNEXPECTED");
    const status = STATUS[appError.code] ?? 400;
    if (status >= 500) logger.error("export_failed", { code: appError.code });
    return new Response(appError.message, { status, headers: { "Cache-Control": "private, no-store", "Content-Type": "text/plain; charset=utf-8" } });
  }
}
