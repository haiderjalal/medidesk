import { z } from "zod";

import { respondWithDocument } from "@/features/patients/services/documentResponse";
import { createMyDocumentLink } from "@/features/portal/repositories/portal.repository";
import { requireUser } from "@/lib/auth/guards";
import { AppError } from "@/lib/errors";

const idsSchema = z.object({ accountId: z.uuid(), documentId: z.uuid() });

/** Opens one shared document. The database checks the share and logs the view. */
export async function GET(_request: Request, { params }: { params: Promise<{ accountId: string; documentId: string }> }): Promise<Response> {
  return respondWithDocument(async () => {
    const ids = idsSchema.safeParse(await params);
    if (!ids.success) throw new AppError("DOCUMENT_NOT_FOUND");
    await requireUser();
    return createMyDocumentLink(ids.data.accountId, ids.data.documentId);
  });
}
