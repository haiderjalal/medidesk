import { ClipboardList } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { Notice } from "@/components/shared/Notice";
import { Card } from "@/components/ui/card";
import { AnswerList } from "@/features/intake/components/AnswerList";
import { IntakeAnswerForm } from "@/features/intake/components/IntakeAnswerForm";
import { openMyIntakeForm } from "@/features/intake/repositories/intake.repository";
import { requirePagePortal } from "@/features/portal/portalGuard";
import { formatDate } from "@/lib/dates/format";

export const metadata: Metadata = { title: "Form" };

export default async function PortalFormPage({ params }: { params: Promise<{ accountId: string; responseId: string }> }): Promise<ReactElement> {
  const { accountId, responseId } = await params;
  const { id, clinic, patient } = await requirePagePortal(accountId);
  const form = await openMyIntakeForm(id, responseId);
  if (!form) notFound();
  return (
    <>
      <PageHeader icon={ClipboardList} title={form.name} description={`About ${patient.full_name}`} back={{ href: `/portal/${id}/forms`, label: "Forms" }} />
      <Card className="max-w-3xl">
        {form.answers ? (
          <div className="space-y-5">
            <Notice tone="success">Your answers were sent{form.submitted_at ? ` on ${formatDate(form.submitted_at, clinic.timezone)}` : ""}.</Notice>
            <AnswerList questions={form.questions} answers={form.answers} />
          </div>
        ) : <IntakeAnswerForm accountId={id} responseId={form.id} questions={form.questions} />}
      </Card>
    </>
  );
}
