import { z } from "zod";

import { createDocumentLink } from "@/features/patients/repositories/document.repository";
import { respondWithDocument } from "@/features/patients/services/documentResponse";
import { getActiveClinic, requirePermission } from "@/lib/auth/guards";
import { AppError } from "@/lib/errors";

/** Opens one document. The database logs who opened it. */
export async function GET(_request: Request, { params }: { params: Promise<{ documentId: string }> }): Promise<Response> {
  return respondWithDocument(async () => {
    const documentId = z.uuid().safeParse((await params).documentId);
    if (!documentId.success) throw new AppError("DOCUMENT_NOT_FOUND");
    const clinic = await getActiveClinic();
    if (!clinic) throw new AppError("UNAUTHENTICATED");
    await requirePermission(clinic.id, "documents.read");
    return createDocumentLink(clinic.id, documentId.data);
  });
}
