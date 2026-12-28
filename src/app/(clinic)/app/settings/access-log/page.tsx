import { Eye } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { Pagination } from "@/components/shared/Pagination";
import { NoAccess, StateMessage } from "@/components/shared/StateMessage";
import { Card } from "@/components/ui/card";
import { listAccessEntries } from "@/features/clinics/repositories/accessLog.repository";
import { getPeopleNames } from "@/features/staff/repositories/people.repository";
import { requirePageClinic } from "@/lib/auth/guards";
import { formatDateTime } from "@/lib/dates/format";
import { parsePage, type SearchParams } from "@/lib/searchParams";

export const metadata: Metadata = { title: "Record access" };

const PAGE_SIZE = 50;
const LABELS = { medical_history: "opened the medical history of", identifier: "viewed a full ID number of", document: "opened a document of", consultation: "opened a consultation of", prescription: "opened a prescription of", intake_form: "opened form answers of" } as const;

export default async function AccessLogPage({ searchParams }: { searchParams: SearchParams }): Promise<ReactElement> {
  const clinic = await requirePageClinic();
  if (!clinic.permissions.has("audit.read")) return <NoAccess />;
  const page = parsePage((await searchParams).page);
  const [{ entries, total }, names] = await Promise.all([listAccessEntries(clinic.id, page, PAGE_SIZE), getPeopleNames(clinic.id)]);
  return (
    <>
      <PageHeader icon={Eye} title="Record access" description="Who opened sensitive patient information. Entries cannot be edited or deleted." />
      {entries.length === 0 ? <StateMessage icon={Eye} title="Nothing on this page" /> : (
        <Card>
          <ul className="divide-y divide-line">
            {entries.map((entry) => (
              <li key={entry.id} className="py-3">
                <p><span className="font-semibold">{entry.via_portal ? "Someone using the patient portal" : names.get(entry.actor_id) ?? "Former member"}</span> {LABELS[entry.resource_type]} {entry.patients ? <Link className="link" href={`/app/patients/${entry.patient_id}`}>{entry.patients.full_name}</Link> : "a patient"}</p>
                <time className="text-xs text-muted" dateTime={entry.created_at}>{formatDateTime(entry.created_at, clinic.timezone)}</time>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Pagination basePath="/app/settings/access-log" page={page} pageSize={PAGE_SIZE} total={total} />
    </>
  );
}
