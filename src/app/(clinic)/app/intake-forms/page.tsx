import { ClipboardList, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { NoAccess, StateMessage } from "@/components/shared/StateMessage";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FormActiveButton } from "@/features/intake/components/IntakeButtons";
import { listIntakeForms } from "@/features/intake/repositories/intake.repository";
import { requirePageClinic } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Intake forms" };

export default async function IntakeFormsPage(): Promise<ReactElement> {
  const clinic = await requirePageClinic();
  if (!clinic.permissions.has("templates.manage")) return <NoAccess />;
  const forms = await listIntakeForms(clinic.id);
  return (
    <>
      <PageHeader icon={ClipboardList} title="Intake forms" description="Questions patients answer in the portal before a visit. Send one from a patient's Forms tab." action={<Button asChild><Link href="/app/intake-forms/new"><Plus aria-hidden="true" />New form</Link></Button>} />
      {forms.length === 0 ? <StateMessage icon={ClipboardList} title="No forms yet">Create one, for example with questions for a first visit.</StateMessage> : (
        <Card className="max-w-3xl">
          <ul className="divide-y divide-line">
            {forms.map((form) => (
              <li key={form.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <p className="flex min-w-0 flex-wrap items-center gap-2"><Link className="link font-semibold break-words" href={`/app/intake-forms/${form.id}`}>{form.name}</Link>{form.active ? null : <StatusBadge tone="neutral" label="Archived" />}</p>
                <FormActiveButton clinicId={clinic.id} formId={form.id} name={form.name} isActive={form.active} />
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
