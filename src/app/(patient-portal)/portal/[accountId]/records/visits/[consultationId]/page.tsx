import { ClipboardPen, FileText } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/card";
import { NoteView } from "@/features/consultations/components/NoteView";
import { requirePagePortal } from "@/features/portal/portalGuard";
import { openMyConsultation } from "@/features/portal/repositories/portal.repository";
import { formatDate, formatDateTime } from "@/lib/dates/format";

export const metadata: Metadata = { title: "Visit" };

export default async function PortalVisitPage({ params }: { params: Promise<{ accountId: string; consultationId: string }> }): Promise<ReactElement> {
  const { accountId, consultationId } = await params;
  const { id, clinic } = await requirePagePortal(accountId);
  const visit = await openMyConsultation(id, consultationId);
  if (!visit) notFound();
  return (
    <>
      <PageHeader icon={ClipboardPen} title={`Visit on ${formatDate(visit.started_at, clinic.timezone)}`} description={visit.doctor_name} back={{ href: `/portal/${id}/records`, label: "Records" }} />
      <Card title="Doctor's note" description={`${visit.version > 1 ? "Corrected" : "Signed"} ${formatDateTime(visit.signed_at, clinic.timezone)}`} icon={FileText}><NoteView content={visit.content} template={visit.template} /></Card>
      <p className="text-muted">Ask your doctor if you do not understand something here.</p>
    </>
  );
}
