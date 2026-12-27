import { ScrollText } from "lucide-react";
import type { Metadata } from "next";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { Pagination } from "@/components/shared/Pagination";
import { NoAccess, StateMessage } from "@/components/shared/StateMessage";
import { Card } from "@/components/ui/card";
import { ActivityTimeline } from "@/features/clinics/components/ActivityTimeline";
import { listAuditEntries } from "@/features/clinics/repositories/clinic.repository";
import { listMembers } from "@/features/staff/repositories/staff.repository";
import { requirePageClinic } from "@/lib/auth/guards";
import { parsePage, type SearchParams } from "@/lib/searchParams";

export const metadata: Metadata = { title: "Audit log" };

const PAGE_SIZE = 50;

export default async function AuditLogPage({ searchParams }: { searchParams: SearchParams }): Promise<ReactElement> {
  const clinic = await requirePageClinic();
  if (!clinic.permissions.has("audit.read")) return <NoAccess />;
  const page = parsePage((await searchParams).page);
  const [{ entries, total }, members] = await Promise.all([listAuditEntries(clinic.id, page, PAGE_SIZE), listMembers(clinic.id)]);
  const names = new Map(members.map((member) => [member.user_id, member.profiles.full_name || member.profiles.email || "Unnamed"]));
  return (
    <>
      <PageHeader icon={ScrollText} title="Audit log" description="Entries cannot be edited or deleted." />
      {entries.length === 0 ? <StateMessage icon={ScrollText} title="Nothing on this page" /> : (
        <Card>
          <ActivityTimeline entries={entries} names={names} timezone={clinic.timezone} />
        </Card>
      )}
      <Pagination basePath="/app/settings/audit-log" page={page} pageSize={PAGE_SIZE} total={total} />
    </>
  );
}
