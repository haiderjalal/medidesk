import { BadgeCheck, CreditCard, ReceiptText, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { Notice } from "@/components/shared/Notice";
import { NoAccess, StateMessage } from "@/components/shared/StateMessage";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card } from "@/components/ui/card";
import { METHOD_LABELS } from "@/features/billing/labels";
import { describeLimits, INTERVAL_LABELS } from "@/features/subscriptions/plan";
import { getClinicPlan, listPlans } from "@/features/subscriptions/repositories/subscription.repository";
import { isClinicContact, requirePageClinic } from "@/lib/auth/guards";
import { formatDate } from "@/lib/dates/format";
import { formatMoney } from "@/lib/money";

export const metadata: Metadata = { title: "Subscription" };

function Usage({ label, used, limit }: { label: string; used: number; limit: number | undefined }): ReactElement {
  const isFull = limit !== undefined && used >= limit;
  return (
    <div className="space-y-2">
      <p className="flex items-center justify-between gap-3"><span className="font-semibold">{label}</span><span className="flex items-center gap-2 tabular-nums">{limit === undefined ? `${used}, no limit` : `${used} of ${limit}`}{isFull ? <StatusBadge tone="warning" label="Full" /> : null}</span></p>
      {limit === undefined ? null : <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-secondary" style={{ width: `${Math.min(100, (used / limit) * 100)}%` }} /></div>}
    </div>
  );
}

export default async function SubscriptionPage(): Promise<ReactElement> {
  const clinic = await requirePageClinic();
  if (!isClinicContact(clinic)) return <NoAccess />;
  const [plan, plans] = await Promise.all([getClinicPlan(clinic.id), listPlans()]);
  if (!plan) return <><PageHeader icon={BadgeCheck} title="Subscription" /><StateMessage icon={BadgeCheck} title="No current subscription">Write to us under Help and support.</StateMessage></>;
  const isTrial = plan.billing_interval === "trial";
  const isFull = (plan.limits.max_staff !== undefined && plan.staff >= plan.limits.max_staff) || (plan.limits.max_doctors !== undefined && plan.doctors >= plan.limits.max_doctors);
  const offered = plans.filter(({ id, active, billing_interval }) => active && billing_interval !== "trial" && id !== plan.plan_id);
  return (
    <>
      <PageHeader icon={BadgeCheck} title="Subscription" description="Your plan, and what it includes." />
      {isFull ? <Notice tone="warning">Your plan is full, so you cannot add more people to the team. Everyone already there keeps working, and patients are never limited.</Notice> : null}
      <div className="grid items-start gap-6 *:min-w-0 lg:grid-cols-2">
        <Card title={plan.name} icon={BadgeCheck} accent="var(--color-teal)" description={isTrial ? "Free while you try MediDesk." : `${formatMoney(plan.price_minor)} ${INTERVAL_LABELS[plan.billing_interval as "month" | "year"]}`} action={<StatusBadge tone={plan.is_writable ? "success" : "warning"} label={plan.is_writable ? (isTrial ? "Trial" : "Active") : "Read-only"} />}>
          <p>{plan.is_writable ? "Ends" : "Ended"} on {formatDate(plan.expires_at, clinic.timezone)}.{plan.is_writable ? "" : " You can still see everything. To start again, write to us under Help and support."}</p>
        </Card>
        <Card title="In use" icon={Users} accent="var(--color-lavender)">
          <div className="space-y-4">
            <Usage label="People in the team" used={plan.staff} limit={plan.limits.max_staff} />
            <Usage label="Doctors" used={plan.doctors} limit={plan.limits.max_doctors} />
          </div>
        </Card>
        {offered.length > 0 ? (
          <Card title={isTrial ? "Plans" : "Other plans"} icon={CreditCard} accent="var(--color-electric)">
            <ul className="divide-y divide-line">
              {offered.map((option) => <li key={option.id} className="py-3"><p className="font-semibold">{option.name}, {formatMoney(option.price_minor)} {option.billing_interval === "trial" ? "" : INTERVAL_LABELS[option.billing_interval]}</p><p className="text-muted">{describeLimits(option.limits)}</p></li>)}
            </ul>
            <p className="mt-4">To choose one, <Link className="link" href="/app/settings/support">write to support</Link>. You cannot pay inside MediDesk.</p>
          </Card>
        ) : null}
        <Card title="Payments" icon={ReceiptText} accent="var(--color-amber)">
          {plan.payments.length === 0 ? <p className="text-muted">None recorded.</p> : (
            <ul className="divide-y divide-line">
              {plan.payments.map((payment) => (
                <li key={payment.id} className="py-3">
                  <p className="flex flex-wrap items-center gap-2 font-semibold tabular-nums">{formatMoney(payment.amount_minor)}{payment.is_void ? <StatusBadge tone="neutral" label="Cancelled" /> : null}</p>
                  <p className="text-xs break-words text-muted">{[payment.plan, METHOD_LABELS[payment.method], payment.reference, formatDate(payment.created_at, clinic.timezone), `until ${formatDate(payment.paid_until, clinic.timezone)}`].filter(Boolean).join(", ")}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
