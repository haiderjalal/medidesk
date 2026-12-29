import { NotebookPen, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { Notice } from "@/components/shared/Notice";
import { NoAccess } from "@/components/shared/StateMessage";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { AccentIcon } from "@/components/ui/accent-icon";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getSpecialtyStyle } from "@/config/specialties";
import { listClinicSpecialtyIds } from "@/features/clinics/repositories/setup.repository";
import { ArchiveTemplateButton } from "@/features/templates/components/ArchiveTemplateButton";
import { listTemplates } from "@/features/templates/repositories/template.repository";
import { requirePageClinic } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Note templates" };

const BASE = "/app/clinical-templates";

export default async function ClinicalTemplatesPage(): Promise<ReactElement> {
  const clinic = await requirePageClinic();
  if (!clinic.permissions.has("templates.manage")) return <NoAccess />;
  const [templates, specialtyIds] = await Promise.all([listTemplates(clinic.id), listClinicSpecialtyIds(clinic.id)]);
  const own = templates.filter(({ source }) => source === "clinic").sort((a, b) => Number(a.archived) - Number(b.archived));
  const isOffered = (id: string | null) => id !== null && specialtyIds.includes(id);
  // The clinic's own specialties come first.
  const starters = templates.filter(({ source }) => source === "starter").sort((a, b) => Number(isOffered(b.specialty_id)) - Number(isOffered(a.specialty_id)));
  return (
    <>
      <PageHeader icon={NotebookPen} title="Note templates" description="Questions added to the ordinary note, chosen by the doctor during a visit." action={<Button asChild><Link href={`${BASE}/new`}><Plus aria-hidden="true" />New template</Link></Button>} />
      <Card title="Your clinic's templates" icon={NotebookPen}>
        {own.length === 0 ? <p className="text-muted">None yet. Start from one below, or write your own.</p> : (
          <ul className="divide-y divide-line">
            {own.map((template) => (
              <li key={template.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2"><Link className="link font-semibold break-words" href={`${BASE}/${template.template_key}`}>{template.name}</Link>{template.archived ? <StatusBadge tone="neutral" label="Archived" /> : null}</p>
                  <p className="text-xs text-muted">{template.specialty}, {template.questions.length} {template.questions.length === 1 ? "question" : "questions"}, version {template.version}</p>
                </div>
                <ArchiveTemplateButton clinicId={clinic.id} templateKey={template.template_key} name={template.name} isArchived={template.archived} />
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title="Start from an example" description="One for each specialty.">
        <div className="space-y-5">
          <Notice tone="warning">These examples have not been checked by a doctor. Read and change them before you save one for your clinic.</Notice>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {starters.map((template) => {
              const { icon, accent } = getSpecialtyStyle(template.specialty ?? "");
              return (
                <li key={template.id}>
                  <Link href={`${BASE}/new?from=${template.template_key}`} className="flex h-full items-center gap-3 rounded-xl border border-line p-4 transition hover:border-secondary hover:shadow-card">
                    <AccentIcon icon={icon} accent={accent} />
                    <span className="min-w-0"><span className="block font-semibold">{template.name}</span><span className="block text-xs text-muted">{template.specialty}, {template.questions.length} questions</span></span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </Card>
    </>
  );
}
