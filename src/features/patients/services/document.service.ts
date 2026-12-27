import "server-only";

import { createHash, randomUUID } from "node:crypto";

import { storeDocument } from "@/features/patients/repositories/document.repository";
import { MAX_DOCUMENT_BYTES, type DocumentInput } from "@/features/patients/schemas/patientSchemas";
import { detectFileType } from "@/features/patients/services/fileType";
import { AppError } from "@/lib/errors";

export async function uploadDocument({ file, ...input }: DocumentInput): Promise<void> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.byteLength > MAX_DOCUMENT_BYTES) throw new AppError("FILE_TOO_LARGE");
  const mimeType = detectFileType(bytes);
  if (!mimeType) throw new AppError("FILE_TYPE");
  await storeDocument({
    ...input,
    id: randomUUID(),
    // Control characters have no place in a name people will read.
    fileName: file.name.replace(/\p{C}/gu, "").slice(-200) || "document",
    mimeType,
    bytes,
    checksum: createHash("sha256").update(bytes).digest("hex"),
  });
}
