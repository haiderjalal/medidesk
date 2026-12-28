import { FileText, Upload } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";

import { Pagination } from "@/components/shared/Pagination";
import { NoAccess } from "@/components/shared/StateMessage";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card } from "@/components/ui/card";
import { ArchiveDocumentButton } from "@/features/patients/components/ArchiveDocumentButton";
import { DocumentUploadForm } from "@/features/patients/components/DocumentUploadForm";
import { DOCUMENT_LABELS } from "@/features/patients/labels";
import { listDocuments } from "@/features/patients/repositories/document.repository";
import { getPatientWith } from "@/features/patients/repositories/patient.repository";
import { ShareButton } from "@/features/portal/components/ShareButton";
import { listSharedRecords } from "@/features/portal/repositories/portalAccess.repository";
import { getPeopleNames } from "@/features/staff/repositories/people.repository";
import { requirePageClinic } from "@/lib/auth/guards";
import { formatDate } from "@/lib/dates/format";
import { parsePage, type SearchParams } from "@/lib/searchParams";

export const metadata: Metadata = { title: "Documents" };

const PAGE_SIZE = 20;

interface DocumentsPageProps {
  params: Promise<{ patientId: string }>;
  searchParams: SearchParams;
}

const formatSize = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);

export default async function DocumentsPage({ params, searchParams }: DocumentsPageProps): Promise<ReactElement> {
  const clinic = await requirePageClinic();
  if (!clinic.permissions.has("patients.read") || !clinic.permissions.has("documents.read")) return <NoAccess />;
  const { patientId } = await params;
  const query = await searchParams;
  const archived = query.show === "archived";
  const page = parsePage(query.page);
  const found = await getPatientWith(clinic.id, patientId, () => Promise.all([listDocuments(clinic.id, patientId, { page, pageSize: PAGE_SIZE, archived }), getPeopleNames(clinic.id), listSharedRecords(clinic.id, patientId, "document")]));
  if (!found) notFound();
  const { records: [documents, names, shared] } = found;
  const basePath = `/app/patients/${patientId}/documents`;
  const canEdit = clinic.permissions.has("documents.create");
  const list = (
    <ul className="divide-y divide-line">
      {documents.items.map((document) => (
        <li key={document.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2">
              {/* Not a Link: prefetching would open, and log, every document in the list. */}
              <a className="link break-words" href={`/app/patients/${patientId}/documents/${document.id}`} target="_blank" rel="noreferrer">{document.title}<span className="sr-only"> (opens in a new tab)</span></a>
              <StatusBadge tone="neutral" label={DOCUMENT_LABELS[document.category]} />
              {shared.has(document.id) && !document.archived ? <StatusBadge tone="success" label="Shared with patient" /> : null}
            </p>
            <p className="text-xs break-all text-muted">{document.file_name}, {formatSize(document.size_bytes)}. {names.get(document.uploaded_by) ?? "Former member"}, {formatDate(document.created_at, clinic.timezone)}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {document.archived ? null : <ShareButton clinicId={clinic.id} kind="document" recordId={document.id} name={document.title} isShared={shared.has(document.id)} canShare={clinic.isWritable} />}
            {canEdit ? <ArchiveDocumentButton title={document.title} document={{ clinicId: clinic.id, patientId: patientId, documentId: document.id, archived: document.archived }} /> : null}
          </div>
        </li>
      ))}
    </ul>
  );
  return (
    <div className="space-y-6">
      <Card title={archived ? "Archived documents" : "Documents"} description="Opening a document is recorded." icon={FileText} accent="var(--color-lavender)" action={<Link className="link py-1" href={archived ? basePath : `${basePath}?show=archived`}>{archived ? "Back to current" : "Archived"}</Link>}>
        {documents.items.length === 0 ? <p className="text-muted">{archived ? "No archived documents here." : "No documents here."}</p> : list}
      </Card>
      <Pagination basePath={basePath} params={archived ? { show: "archived" } : undefined} page={page} pageSize={PAGE_SIZE} total={documents.total} />
      {canEdit ? <Card title="Upload a document" icon={Upload} accent="var(--color-teal)"><DocumentUploadForm clinicId={clinic.id} patientId={patientId} /></Card> : null}
    </div>
  );
}
