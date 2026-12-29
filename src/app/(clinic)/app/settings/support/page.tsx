import { Eye, LifeBuoy, MessagesSquare, Send } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { NoAccess } from "@/components/shared/StateMessage";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card } from "@/components/ui/card";
import { DecideAccessButtons, EndAccessButton } from "@/features/support/components/AccessButtons";
import { SupportRequestForm } from "@/features/support/components/SupportRequestForm";
import { ACCESS_STATE, CATEGORY_LABELS, SUPPORT_STATUS } from "@/features/support/labels";
import { listSupportAccess, listSupportRequests } from "@/features/support/repositories/support.repository";
import { isClinicContact, requirePageClinic } from "@/lib/auth/guards";
import { formatDateTime } from "@/lib/dates/format";

export const metadata: Metadata = { title: "Help and support" };

export default async function SupportPage(): Promise<ReactElement> {
  const clinic = await requirePageClinic();
  if (!isClinicContact(clinic)) return <NoAccess />;
  const [requests, access] = await Promise.all([listSupportRequests(clinic.id), listSupportAccess(clinic.id)]);
  const isOwner = clinic.roleKey === "clinic_owner";
  return (
    <>
      <PageHeader icon={LifeBuoy} title="Help and support" description="Write to MediDesk, and decide what support may see." />
      <div className="grid items-start gap-6 *:min-w-0 lg:grid-cols-2">
        <div className="space-y-6">
          <Card title="Write to support" icon={Send} accent="var(--color-teal)"><SupportRequestForm clinicId={clinic.id} /></Card>
          <Card title="Your requests" icon={MessagesSquare}>
            {requests.length === 0 ? <p className="text-muted">None yet.</p> : (
              <ul className="divide-y divide-line">
                {requests.map((request) => (
                  <li key={request.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div className="min-w-0"><Link className="link font-semibold break-words" href={`/app/settings/support/${request.id}`}>{request.subject}</Link><p className="text-xs text-muted">{CATEGORY_LABELS[request.category]}, {formatDateTime(request.updated_at, clinic.timezone)}</p></div>
                    <StatusBadge {...SUPPORT_STATUS[request.status]} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
        <Card title="Support access" description="Support sees nothing in your clinic unless an owner allows it, and never your patients." icon={Eye} accent="var(--color-lavender)">
          {access.length === 0 ? <p className="text-muted">Support has never asked.</p> : (
            <ul className="divide-y divide-line">
              {access.map((grant) => (
                <li key={grant.id} className="space-y-3 py-4">
                  <div>
                    <p className="flex flex-wrap items-center gap-2"><span className="font-semibold break-words">{grant.admin_name}</span><StatusBadge {...ACCESS_STATE[grant.state]} /></p>
                    <p className="mt-1 break-words">{grant.reason}</p>
                    <p className="text-xs text-muted">Asked {formatDateTime(grant.requested_at, clinic.timezone)} for {grant.hours} {grant.hours === 1 ? "hour" : "hours"}{grant.state === "approved" && grant.expires_at ? `, ends ${formatDateTime(grant.expires_at, clinic.timezone)}` : ""}</p>
                  </div>
                  {grant.state === "requested" ? (isOwner ? <DecideAccessButtons clinicId={clinic.id} grantId={grant.id} adminName={grant.admin_name} hours={grant.hours} /> : <p className="text-muted">Only a clinic owner can answer.</p>) : null}
                  {grant.state === "approved" && isOwner ? <EndAccessButton clinicId={clinic.id} grantId={grant.id} /> : null}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
