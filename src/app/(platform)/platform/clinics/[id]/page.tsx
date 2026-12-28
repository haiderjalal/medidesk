import { CalendarClock, CreditCard, Eye, Hospital, Power, ReceiptText } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";
import { z } from "zod";

import { PageHeader } from "@/components/layout/PageHeader";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card } from "@/components/ui/card";
import { DEFAULT_TIMEZONE } from "@/config/defaults";
import { ClinicStatusForm } from "@/features/platform-admin/components/ClinicStatusForm";
import { ExtendSubscriptionForm } from "@/features/platform-admin/components/ExtendSubscriptionForm";
import { getClinic } from "@/features/platform-admin/repositories/platform.repository";
import { PaymentRows } from "@/features/subscriptions/components/PaymentRows";
import { SetPlanForm } from "@/features/subscriptions/components/SetPlanForm";
import { listPlans, listSubscriptionPayments } from "@/features/subscriptions/repositories/subscription.repository";
import { EndAccessButton } from "@/features/support/components/AccessButtons";
import { RequestAccessForm } from "@/features/support/components/RequestAccessForm";
import { ACCESS_STATE } from "@/features/support/labels";
import { getMyAccess } from "@/features/support/repositories/support.repository";
import { requirePagePlatformAdmin } from "@/lib/auth/guards";
import { formatDate, formatDateTime, getToday } from "@/lib/dates/format";

export const metadata: Metadata = { title: "Clinic" };

export default async function PlatformClinicPage({ params }: { params: Promise<{ id: string }> }): Promise<ReactElement> {
  await requirePagePlatformAdmin();
  const id = z.uuid().safeParse((await params).id);
  const clinic = id.success ? await getClinic(id.data) : null;
  if (!clinic) notFound();
  const [subscription] = clinic.subscriptions;
  const [plans, payments, access] = await Promise.all([listPlans(), listSubscriptionPayments(clinic.id, { page: 1, pageSize: 20 }), getMyAccess(clinic.id)]);
  const offered = plans.filter(({ active, billing_interval }) => active && billing_interval !== "trial");
  const today = getToday(DEFAULT_TIMEZONE);
  const paidUntil = subscription?.status === "active" ? getToday(DEFAULT_TIMEZONE, new Date(subscription.expires_at)) : today;
  const isAccessOpen = access?.state === "requested" || access?.state === "approved";
  return (
    <>
      <PageHeader back={{ href: "/platform/clinics", label: "Back to clinics" }} icon={Hospital} title={clinic.name} description={[clinic.slug, clinic.city, clinic.email, clinic.phone].filter(Boolean).join(", ")} />
      <div className="grid gap-4 md:grid-cols-2">
        <Card icon={CalendarClock} accent="var(--color-amber)" title="Subscription" description={subscription ? `${subscription.plan.name}, ${subscription.status}. Ends ${formatDate(subscription.expires_at, DEFAULT_TIMEZONE)}.` : "No current subscription."}>
          <ExtendSubscriptionForm clinicId={clinic.id} />
        </Card>
        <Card icon={CreditCard} accent="var(--color-teal)" title="Plan and payment" description="Record a payment you received, and choose how long it lasts.">
          {offered.length === 0 ? <p>You have no plans yet. <Link className="link" href="/platform/plans">Add a plan</Link></p> : <SetPlanForm key={paidUntil} clinicId={clinic.id} plans={offered} startsOn={paidUntil > today ? paidUntil : today} />}
        </Card>
        <Card icon={Eye} accent="var(--color-lavender)" title="Support access" description="Settings, staff and counts only. Never patients.">
          <div className="space-y-4">
            {access ? <div className="flex flex-wrap items-center gap-2"><StatusBadge {...ACCESS_STATE[access.state]} /><span className="text-muted">{access.state === "approved" && access.expires_at ? `Until ${formatDateTime(access.expires_at, DEFAULT_TIMEZONE)}` : `Asked ${formatDateTime(access.requested_at, DEFAULT_TIMEZONE)}`}</span></div> : null}
            {access?.state === "approved" ? <p><Link className="link" href={`/platform/clinics/${clinic.id}/support-view`}>Open settings and staff</Link></p> : null}
            {access && isAccessOpen ? <EndAccessButton grantId={access.id} label={access.state === "approved" ? "End access" : "Withdraw"} /> : <RequestAccessForm clinicId={clinic.id} />}
          </div>
        </Card>
        <Card icon={Power} accent="var(--color-coral)" title="Status" description={clinic.status === "active" ? "The clinic is active. Suspending makes it read-only." : "The clinic is suspended and read-only."}>
          <ClinicStatusForm key={clinic.status} clinicId={clinic.id} status={clinic.status} />
        </Card>
        <Card icon={ReceiptText} title="Payments" className="md:col-span-2"><PaymentRows payments={payments.items} showClinic={false} /></Card>
      </div>
    </>
  );
}
