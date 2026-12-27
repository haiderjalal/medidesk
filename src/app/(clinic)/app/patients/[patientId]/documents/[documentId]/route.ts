import { z } from "zod";

import { createDocumentLink } from "@/features/patients/repositories/document.repository";
import { getActiveClinic, requirePermission } from "@/lib/auth/guards";
import { AppError } from "@/lib/errors";
import { logger } from "@/lib/logger";

const HEADERS = { "Cache-Control": "private, no-store" };

/** Opens one document through a link that expires within a minute. The database logs who opened it. */
export async function GET(_request: Request, { params }: { params: Promise<{ documentId: string }> }): Promise<Response> {
  try {
    const documentId = z.uuid().safeParse((await params).documentId);
    if (!documentId.success) throw new AppError("DOCUMENT_NOT_FOUND");
    const clinic = await getActiveClinic();
    if (!clinic) throw new AppError("UNAUTHENTICATED");
    await requirePermission(clinic.id, "documents.read");
    return new Response(null, { status: 302, headers: { ...HEADERS, Location: await createDocumentLink(clinic.id, documentId.data) } });
  } catch (error) {
    const appError = error instanceof AppError ? error : new AppError("UNEXPECTED");
    if (appError.code === "UNEXPECTED" || appError.code === "UNAVAILABLE") logger.error("open_document_failed", { cause: (appError.cause as { code?: string } | undefined)?.code ?? "unknown" });
    const status = { UNAUTHENTICATED: 401, FORBIDDEN: 403, UNEXPECTED: 500, UNAVAILABLE: 503 }[appError.code as string] ?? 404;
    return new Response(appError.message, { status, headers: { ...HEADERS, "Content-Type": "text/plain; charset=utf-8" } });
  }
}
