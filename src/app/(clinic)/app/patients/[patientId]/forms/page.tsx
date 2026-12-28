import { ClipboardList, Send } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { NoAccess } from "@/components/shared/StateMessage";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card } from "@/components/ui/card";
import { SendFormPanel, WithdrawFormButton } from "@/features/intake/components/IntakeButtons";
import { listIntakeForms, listIntakeResponses } from "@/features/intake/repositories/intake.repository";
import { getPatientWith } from "@/features/patients/repositories/patient.repository";
import { getPortalAccess } from "@/features/portal/repositories/portalAccess.repository";
import { requirePageClinic } from "@/lib/auth/guards";
import { formatDate } from "@/lib/dates/format";

export const metadata: Metadata = { title: "Forms" };

const STATUS = { sent: { label: "Waiting for the patient", tone: "neutral" }, submitted: { label: "New answers", tone: "warning" }, reviewed: { label: "Read", tone: "success" } } as const;

export default async function PatientFormsPage({ params }: { params: Promise<{ patientId: string }> }): Promise<ReactElement> {
  const [clinic, { patientId }] = await Promise.all([requirePageClinic(), params]);
  if (!clinic.permissions.has("patients.read")) return <NoAccess />;
  const found = await getPatientWith(clinic.id, patientId, () => Promise.all([listIntakeResponses(clinic.id, patientId), listIntakeForms(clinic.id), getPortalAccess(clinic.id, patientId)]));
  if (!found) notFound();
  const { patient, records: [responses, forms, access] } = found;
  const canSend = clinic.permissions.has("patients.update");
  const canRead = clinic.permissions.has("consultations.read");
  const activeForms = forms.filter(({ active }) => active);
  return (
    <div className="space-y-6">
      <Card title="Intake forms" description={canRead ? "What the patient wrote. It is not part of the medical record until you add it. Opening answers is recorded." : "Only clinical staff can read the answers."} icon={ClipboardList} accent="var(--color-lavender)">
        {responses.length === 0 ? <p className="text-muted">No forms sent yet.</p> : (
          <ul className="divide-y divide-line">
            {responses.map((response) => (
              <li key={response.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  {/* Opening is logged, so it must not be loaded in advance. */}
                  <p className="font-semibold break-words">{canRead && response.status !== "sent" ? <Link className="link" href={`/app/patients/${patient.id}/forms/${response.id}`} prefetch={false}>{response.name}</Link> : response.name}</p>
                  <p className="text-xs text-muted">{response.submitted_at ? `Answered ${formatDate(response.submitted_at, clinic.timezone)}` : `Sent ${formatDate(response.created_at, clinic.timezone)}`}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge {...STATUS[response.status]} />
                  {canSend && response.status === "sent" ? <WithdrawFormButton clinicId={clinic.id} responseId={response.id} name={response.name} /> : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {canSend && patient.status === "active" ? (
        <Card title="Send a form" icon={Send} accent="var(--color-teal)">
          <div className="space-y-4">
            {access.accounts.length === 0 ? <Notice tone="warning">Nobody uses this patient&apos;s portal yet. <Link className="link" href={`/app/patients/${patient.id}`}>Send a portal link</Link> so they can see the form.</Notice> : null}
            {activeForms.length === 0
              ? <p className="text-muted">There is no form to send. {clinic.permissions.has("templates.manage") ? <Link className="link" href="/app/intake-forms/new">Create one</Link> : "A doctor or the owner can create one."}</p>
              : <SendFormPanel clinicId={clinic.id} patientId={patient.id} forms={activeForms} />}
          </div>
        </Card>
      ) : null}
    </div>
  );
}
