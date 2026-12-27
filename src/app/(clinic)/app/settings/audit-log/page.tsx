import type { Metadata } from "next";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { Pagination } from "@/components/shared/Pagination";
import { NoAccess, StateMessage } from "@/components/shared/StateMessage";
import { Card } from "@/components/ui/card";
import { describeAuditAction } from "@/features/clinics/auditLabels";
import { listAuditEntries } from "@/features/clinics/repositories/clinic.repository";
import { listMembers } from "@/features/staff/repositories/staff.repository";
import { requirePageClinic } from "@/lib/auth/guards";
import { formatDateTime } from "@/lib/dates/format";
import { parsePage, type SearchParams } from "@/lib/searchParams";

export const metadata: Metadata = { title: "Audit log" };

const PAGE_SIZE = 50;

export default async function AuditLogPage({ searchParams }: { searchParams: SearchParams }): Promise<ReactElement> {
  const clinic = await requirePageClinic();
  if (!clinic.permissions.has("audit.read")) return <NoAccess />;
  const page = parsePage((await searchParams).page);
  const [{ entries, total }, members] = await Promise.all([listAuditEntries(clinic.id, page, PAGE_SIZE), listMembers(clinic.id)]);
  const names = new Map(members.map((member) => [member.user_id, member.profiles.full_name || member.profiles.email]));
  return (
    <>
      <PageHeader title="Audit log" description="Entries cannot be edited or deleted." />
      {entries.length === 0 ? <StateMessage title="Nothing on this page" /> : (
        <Card>
          <ul className="divide-y divide-line">
            {entries.map((entry) => (
              <li key={entry.id} className="flex flex-wrap justify-between gap-2 py-3">
                <span>{describeAuditAction(entry)}</span>
                <span className="text-muted">
                  {entry.action.startsWith("platform.") ? "MediDesk support" : (entry.actor_id && names.get(entry.actor_id)) || "Former or unlisted member"}, {formatDateTime(entry.created_at, clinic.timezone)}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Pagination basePath="/app/settings/audit-log" page={page} pageSize={PAGE_SIZE} total={total} />
    </>
  );
}
