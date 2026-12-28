import { ClipboardList } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card } from "@/components/ui/card";
import { listMyIntakeForms } from "@/features/intake/repositories/intake.repository";
import { requirePagePortal } from "@/features/portal/portalGuard";
import { formatDate } from "@/lib/dates/format";

export const metadata: Metadata = { title: "Forms" };

export default async function PortalFormsPage({ params }: { params: Promise<{ accountId: string }> }): Promise<ReactElement> {
  const { id, clinic } = await requirePagePortal((await params).accountId);
  const forms = await listMyIntakeForms(id);
  return (
    <>
      <PageHeader icon={ClipboardList} title="Forms" description="Questions from your clinic. Your answers go to the clinical staff." />
      <Card>
        {forms.length === 0 ? <p className="text-muted">The clinic has not sent you a form.</p> : (
          <ul className="divide-y divide-line">
            {forms.map((form) => (
              <li key={form.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <Link className="link font-semibold break-words" href={`/portal/${id}/forms/${form.id}`} prefetch={false}>{form.name}</Link>
                  <p className="text-xs text-muted">{form.submitted_at ? `Answered ${formatDate(form.submitted_at, clinic.timezone)}` : `Sent ${formatDate(form.created_at, clinic.timezone)}`}</p>
                </div>
                <StatusBadge {...(form.is_open ? { tone: "warning", label: "To fill in" } as const : { tone: "success", label: "Sent" } as const)} />
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
