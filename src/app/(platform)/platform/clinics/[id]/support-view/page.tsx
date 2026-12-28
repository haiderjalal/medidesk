import { Eye, Gauge, Settings, Users } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { Notice } from "@/components/shared/Notice";
import { StateMessage } from "@/components/shared/StateMessage";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card } from "@/components/ui/card";
import { DEFAULT_TIMEZONE } from "@/config/defaults";
import { getClinic } from "@/features/platform-admin/repositories/platform.repository";
import { EndAccessButton } from "@/features/support/components/AccessButtons";
import { viewClinicAsSupport } from "@/features/support/repositories/support.repository";
import { requirePagePlatformAdmin } from "@/lib/auth/guards";
import { formatDateTime } from "@/lib/dates/format";
import { AppError } from "@/lib/errors";

export const metadata: Metadata = { title: "Support view" };

const MEGABYTE = 1024 * 1024;

function Facts({ facts }: { facts: [label: string, value: string | number][] }): ReactElement {
  return <dl className="divide-y divide-line">{facts.map(([label, value]) => <div key={label} className="flex justify-between gap-4 py-2.5"><dt className="text-muted">{label}</dt><dd className="font-medium tabular-nums">{value}</dd></div>)}</dl>;
}

export default async function SupportViewPage({ params }: { params: Promise<{ id: string }> }): Promise<ReactElement> {
  await requirePagePlatformAdmin();
  const { id } = await params;
  const clinic = await getClinicOrNotFound(id);
  const back = { href: `/platform/clinics/${clinic.id}`, label: clinic.name };
  const view = await viewClinicAsSupport(clinic.id).catch((error: unknown) => {
    if (error instanceof AppError && error.code === "SUPPORT_ACCESS_REQUIRED") return null;
    throw error;
  });
  if (!view) return <><PageHeader icon={Eye} title="Support view" back={back} /><StateMessage icon={Eye} title="No access">An owner of this clinic has not allowed access, or the time is up.</StateMessage></>;
  const { counts, limits } = view;
  const yesNo = (value: boolean) => (value ? "On" : "Off");
  const ofLimit = (used: number, limit: number | undefined) => (limit === undefined ? String(used) : `${used} of ${limit}`);
  return (
    <>
      <PageHeader icon={Eye} title={`Support view: ${clinic.name}`} back={back} action={<EndAccessButton grantId={view.grant_id} label="End access" />} />
      <Notice tone="warning">Allowed until {formatDateTime(view.expires_at, DEFAULT_TIMEZONE)}. The owner can see in the audit log that you looked.</Notice>
      <div className="grid items-start gap-6 *:min-w-0 lg:grid-cols-2">
        <Card title="Settings" icon={Settings}>
          <Facts facts={[["Timezone", view.timezone], ["Online booking", yesNo(view.online_booking)], ["Patient emails", yesNo(view.send_emails)], ["Locations in use", view.locations], ["Services offered", view.services]]} />
        </Card>
        <Card title="Usage" icon={Gauge} accent="var(--color-teal)">
          <Facts facts={[
            ["People in the team", ofLimit(view.staff_count, limits?.max_staff)], ["Doctors", ofLimit(view.doctor_count, limits?.max_doctors)], ["Patients", counts.patients],
            ["Appointments, 30 days", counts.appointments_30_days], ["Consultations, 30 days", counts.consultations_30_days], ["Invoices, 30 days", counts.invoices_30_days],
            ["Documents", `${counts.documents} (${(counts.document_bytes / MEGABYTE).toFixed(1)} MB)`], ["Failed emails, 30 days", counts.failed_emails_30_days],
          ]} />
        </Card>
        <Card title="Staff" icon={Users} accent="var(--color-lavender)" className="lg:col-span-2">
          <ul className="divide-y divide-line">
            {view.staff.map((member) => (
              <li key={member.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0"><p className="font-semibold break-words">{member.name}</p><p className="text-xs break-words text-muted">{[member.email, member.role, member.is_doctor ? "sees patients" : null].filter(Boolean).join(", ")}</p></div>
                <StatusBadge tone={member.status === "active" ? "success" : "neutral"} label={member.status === "active" ? "Active" : "Suspended"} />
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}

async function getClinicOrNotFound(id: string) {
  const clinic = /^[0-9a-f-]{36}$/i.test(id) ? await getClinic(id) : null;
  return clinic ?? notFound();
}
