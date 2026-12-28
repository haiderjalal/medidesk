import "server-only";

import { z } from "zod";

import { AppError, fromDatabaseError } from "@/lib/errors";
import { readPage, toRange, type PageOf, type PageRequest } from "@/lib/paging";
import { createUserClient } from "@/lib/supabase/server";

const BUCKET = "patient-documents";
const LINK_SECONDS = 60;

const documentSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  category: z.enum(["lab_report", "imaging", "referral", "prescription", "consent_form", "other"]),
  file_name: z.string(),
  mime_type: z.string(),
  size_bytes: z.number(),
  uploaded_by: z.uuid(),
  created_at: z.string(),
  archived: z.boolean(),
});
export type PatientDocument = z.infer<typeof documentSchema>;

export interface NewDocument {
  id: string;
  clinicId: string;
  patientId: string;
  title: string;
  category: PatientDocument["category"];
  fileName: string;
  mimeType: string;
  bytes: Uint8Array;
  checksum: string;
}

export async function listDocuments(clinicId: string, patientId: string, request: PageRequest & { archived: boolean }): Promise<PageOf<PatientDocument>> {
  const answer = await (await createUserClient())
    .from("documents").select("id, title, category, file_name, mime_type, size_bytes, uploaded_by, created_at, archived", { count: "exact" })
    .eq("clinic_id", clinicId).eq("patient_id", patientId).eq("archived", request.archived)
    .order("created_at", { ascending: false }).order("id").range(...toRange(request));
  return readPage(answer, (rows) => z.array(documentSchema).parse(rows));
}

/** Storage accepts the file only because the row exists; the row is listed only once the file does. */
export async function storeDocument(document: NewDocument): Promise<void> {
  const supabase = await createUserClient();
  const inserted = await supabase.from("documents").insert({
    id: document.id,
    clinic_id: document.clinicId,
    patient_id: document.patientId,
    title: document.title,
    category: document.category,
    file_name: document.fileName,
    mime_type: document.mimeType,
    size_bytes: document.bytes.byteLength,
    checksum: document.checksum,
  });
  if (inserted.error) throw fromDatabaseError(inserted.error);
  const uploaded = await supabase.storage
    .from(BUCKET)
    .upload(`${document.clinicId}/${document.patientId}/${document.id}`, document.bytes, { contentType: document.mimeType, upsert: false });
  if (uploaded.error) throw new AppError("UPLOAD_FAILED", { cause: uploaded.error });
  const finished = await supabase.rpc("finish_document_upload", { p_clinic_id: document.clinicId, p_document_id: document.id });
  if (finished.error) throw fromDatabaseError(finished.error);
}

/** Checks access and logs it in the database, then signs a link that expires within a minute. */
export async function createDocumentLink(clinicId: string, documentId: string): Promise<string> {
  const supabase = await createUserClient();
  const opened = await supabase.rpc("open_document", { p_clinic_id: clinicId, p_document_id: documentId });
  if (opened.error) throw fromDatabaseError(opened.error);
  return createSignedDocumentUrl(z.string().parse(opened.data));
}

/** Storage checks again that the signed-in person may read the file. */
export async function createSignedDocumentUrl(path: string): Promise<string> {
  const { data, error } = await (await createUserClient()).storage.from(BUCKET).createSignedUrl(path, LINK_SECONDS);
  if (error) throw new AppError("DOCUMENT_NOT_FOUND", { cause: error });
  return data.signedUrl;
}

export async function setDocumentArchived(item: { clinicId: string; patientId: string; documentId: string; archived: boolean }): Promise<void> {
  const { data, error } = await (await createUserClient())
    .from("documents").update({ archived: item.archived })
    .eq("clinic_id", item.clinicId).eq("patient_id", item.patientId).eq("id", item.documentId).select("id");
  if (error) throw fromDatabaseError(error);
  if (data.length === 0) throw new AppError("FORBIDDEN");
}
