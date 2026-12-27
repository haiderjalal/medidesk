import { FileText, Upload } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";

import { NoAccess } from "@/components/shared/StateMessage";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
import { ArchiveDocumentButton } from "@/features/patients/components/ArchiveDocumentButton";
import { DocumentUploadForm } from "@/features/patients/components/DocumentUploadForm";
import { DOCUMENT_LABELS } from "@/features/patients/labels";
import { listDocuments, type PatientDocument } from "@/features/patients/repositories/document.repository";
import { getPatient } from "@/features/patients/repositories/patient.repository";
import { getPeopleNames } from "@/features/staff/repositories/people.repository";
import { requirePageClinic } from "@/lib/auth/guards";
import { formatDate } from "@/lib/dates/format";

export const metadata: Metadata = { title: "Documents" };

const formatSize = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);

export default async function DocumentsPage({ params }: { params: Promise<{ patientId: string }> }): Promise<ReactElement> {
  const clinic = await requirePageClinic();
  if (!clinic.permissions.has("patients.read") || !clinic.permissions.has("documents.read")) return <NoAccess />;
  const patient = await getPatient(clinic.id, (await params).patientId);
  if (!patient) notFound();
  const [documents, names] = await Promise.all([listDocuments(clinic.id, patient.id), getPeopleNames(clinic.id)]);
  const canEdit = clinic.permissions.has("documents.create");
  const current = documents.filter(({ archived }) => !archived);
  const archived = documents.filter((document) => document.archived);
  const renderList = (items: PatientDocument[]) => (
    <ul className="divide-y divide-line">
      {items.map((document) => (
        <li key={document.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2">
              {/* Not a Link: prefetching would open, and log, every document in the list. */}
              <a className="link break-words" href={`/app/patients/${patient.id}/documents/${document.id}`} target="_blank" rel="noreferrer">{document.title}<span className="sr-only"> (opens in a new tab)</span></a>
              <StatusBadge tone="neutral" label={DOCUMENT_LABELS[document.category]} />
            </p>
            <p className="text-xs break-all text-muted">{document.file_name}, {formatSize(document.size_bytes)}. {names.get(document.uploaded_by) ?? "Former member"}, {formatDate(document.created_at, clinic.timezone)}</p>
          </div>
          {canEdit ? <ArchiveDocumentButton title={document.title} document={{ clinicId: clinic.id, patientId: patient.id, documentId: document.id, archived: document.archived }} /> : null}
        </li>
      ))}
    </ul>
  );
  return (
    <div className="space-y-6">
      <Card title="Documents" description="Opening a document is recorded." icon={FileText} accent="var(--color-lavender)">
        {current.length === 0 ? <p className="text-muted">No documents yet.</p> : renderList(current)}
        {archived.length > 0 ? <Disclosure label={`Archived (${archived.length})`}>{renderList(archived)}</Disclosure> : null}
      </Card>
      {canEdit ? <Card title="Upload a document" icon={Upload} accent="var(--color-teal)"><DocumentUploadForm clinicId={clinic.id} patientId={patient.id} /></Card> : null}
    </div>
  );
}
