import type { Metadata } from "next";
import Link from "next/link";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card } from "@/components/ui/card";
import { getSubscription } from "@/features/clinics/repositories/clinic.repository";
import { requirePageClinic } from "@/lib/auth/guards";
import { formatDate } from "@/lib/dates/format";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage(): Promise<ReactElement> {
  const clinic = await requirePageClinic();
  const subscription = await getSubscription(clinic.id);
  return (
    <>
      <PageHeader title="Dashboard" />
      <div className="grid gap-4 md:grid-cols-2">
        <Card title="Subscription">
          {subscription ? (
            <div className="space-y-2">
              <StatusBadge tone={clinic.isWritable ? "success" : "warning"} label={clinic.isWritable ? (subscription.status === "trialing" ? "Trial" : "Active") : "Read-only"} />
              <p>Ends on {formatDate(subscription.expires_at, clinic.timezone)}.</p>
            </div>
          ) : (
            <p>No current subscription.</p>
          )}
        </Card>
        {clinic.permissions.has("staff.manage") ? (
          <Card title="Your team" description="Invite doctors and reception staff, and choose what each can do.">
            <Link className="text-primary underline" href="/app/staff">Manage staff</Link>
          </Card>
        ) : null}
      </div>
    </>
  );
}
