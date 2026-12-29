import { NotebookPen } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { Notice } from "@/components/shared/Notice";
import { NoAccess } from "@/components/shared/StateMessage";
import { Card } from "@/components/ui/card";
import { listSpecialties } from "@/features/clinics/repositories/setup.repository";
import { TemplateEditor } from "@/features/templates/components/TemplateEditor";
import { listTemplates } from "@/features/templates/repositories/template.repository";
import { requirePageClinic } from "@/lib/auth/guards";
import { firstValue, type SearchParams } from "@/lib/searchParams";

export const metadata: Metadata = { title: "Note template" };

/** Also serves "new", which can start from one of MediDesk's examples. */
export default async function ClinicalTemplatePage({ params, searchParams }: { params: Promise<{ templateKey: string }>; searchParams: SearchParams }): Promise<ReactElement> {
  const [clinic, { templateKey }, query] = await Promise.all([requirePageClinic(), params, searchParams]);
  if (!clinic.permissions.has("templates.manage")) return <NoAccess />;
  const [templates, specialties] = await Promise.all([listTemplates(clinic.id), listSpecialties()]);
  const isNew = templateKey === "new";
  const from = firstValue(query.from);
  const template = templates.find(({ template_key, source }) => (isNew ? source === "starter" && template_key === from : source === "clinic" && template_key === templateKey));
  if (!template && !isNew) notFound();
  return (
    <>
      <PageHeader icon={NotebookPen} title={isNew ? "New template" : "Edit template"} description={isNew ? undefined : "Notes already written keep their old questions."} back={{ href: "/app/clinical-templates", label: "Note templates" }} />
      {isNew && template ? <div className="max-w-3xl"><Notice tone="warning">This example has not been checked by a doctor. Read every question before you save it.</Notice></div> : null}
      <Card className="max-w-3xl">
        <TemplateEditor
          clinicId={clinic.id}
          templateKey={isNew ? null : templateKey}
          name={template?.name ?? ""}
          specialtyId={template?.specialty_id ?? ""}
          specialties={specialties}
          questions={template?.questions ?? [{ id: "q1", label: "", type: "short", required: false, options: [] }]}
        />
      </Card>
    </>
  );
}
