import { ClipboardList } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { NoAccess } from "@/components/shared/StateMessage";
import { Card } from "@/components/ui/card";
import { IntakeFormEditor } from "@/features/intake/components/IntakeFormEditor";
import { getIntakeForm } from "@/features/intake/repositories/intake.repository";
import { requirePageClinic } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Intake form" };

/** Also serves "new". */
export default async function IntakeFormPage({ params }: { params: Promise<{ formId: string }> }): Promise<ReactElement> {
  const [clinic, { formId }] = await Promise.all([requirePageClinic(), params]);
  if (!clinic.permissions.has("templates.manage")) return <NoAccess />;
  const form = formId === "new" ? null : await getIntakeForm(clinic.id, formId);
  if (!form && formId !== "new") notFound();
  return (
    <>
      <PageHeader icon={ClipboardList} title={form ? "Edit form" : "New form"} description={form ? "Forms already sent keep their old questions." : undefined} back={{ href: "/app/intake-forms", label: "Intake forms" }} />
      <Card className="max-w-3xl">
        <IntakeFormEditor clinicId={clinic.id} formId={form?.id ?? null} name={form?.name ?? ""} questions={form?.questions ?? [{ id: "q1", label: "", type: "short", required: false, options: [] }]} />
      </Card>
    </>
  );
}
