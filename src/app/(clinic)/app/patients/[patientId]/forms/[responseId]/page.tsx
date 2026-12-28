import { ClipboardList } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";

import { NoAccess } from "@/components/shared/StateMessage";
import { Card } from "@/components/ui/card";
import { AnswerList } from "@/features/intake/components/AnswerList";
import { ReviewFormButton } from "@/features/intake/components/IntakeButtons";
import { openIntakeResponse } from "@/features/intake/repositories/intake.repository";
import { requirePageClinic } from "@/lib/auth/guards";
import { formatDateTime } from "@/lib/dates/format";

export const metadata: Metadata = { title: "Form answers" };

export default async function IntakeResponsePage({ params }: { params: Promise<{ patientId: string; responseId: string }> }): Promise<ReactElement> {
  const [clinic, { patientId, responseId }] = await Promise.all([requirePageClinic(), params]);
  if (!clinic.permissions.has("consultations.read")) return <NoAccess />;
  const response = await openIntakeResponse(clinic.id, responseId);
  if (!response || response.patient_id !== patientId) notFound();
  return (
    <Card
      title={response.name}
      description={`Answered in the portal by ${response.submitted_by}, ${formatDateTime(response.submitted_at, clinic.timezone)}`}
      icon={ClipboardList}
      accent="var(--color-lavender)"
      action={<Link className="link py-1" href={`/app/patients/${patientId}/forms`}>All forms</Link>}
      className="max-w-3xl"
    >
      <div className="space-y-5">
        <AnswerList questions={response.questions} answers={response.answers} />
        {response.reviewed_at ? <p className="text-muted">Read by {response.reviewed_by}, {formatDateTime(response.reviewed_at, clinic.timezone)}</p> : clinic.permissions.has("consultations.create") ? <ReviewFormButton clinicId={clinic.id} responseId={response.id} /> : null}
      </div>
    </Card>
  );
}
