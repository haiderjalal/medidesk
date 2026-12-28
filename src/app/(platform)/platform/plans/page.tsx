import { CreditCard, Plus } from "lucide-react";
import type { Metadata } from "next";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { Notice } from "@/components/shared/Notice";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
import { PlanForm } from "@/features/subscriptions/components/PlanForm";
import { describeLimits, INTERVAL_LABELS } from "@/features/subscriptions/plan";
import { listPlans, type Plan } from "@/features/subscriptions/repositories/subscription.repository";
import type { SavePlanInput } from "@/features/subscriptions/schemas/planSchemas";
import { requirePagePlatformAdmin } from "@/lib/auth/guards";
import { formatMoney, toMoneyInput } from "@/lib/money";

export const metadata: Metadata = { title: "Plans" };

const NEW_PLAN: SavePlanInput = { planId: null, name: "", price: "", interval: "month", trialDays: "", maxDoctors: "", maxStaff: "", active: true };

const toValues = (plan: Plan): SavePlanInput => ({
  planId: plan.id, name: plan.name, price: toMoneyInput(plan.price_minor), interval: plan.billing_interval, trialDays: String(plan.trial_days ?? ""),
  maxDoctors: String(plan.limits.max_doctors ?? ""), maxStaff: String(plan.limits.max_staff ?? ""), active: plan.active,
});

export default async function PlansPage(): Promise<ReactElement> {
  await requirePagePlatformAdmin();
  const plans = await listPlans();
  return (
    <>
      <PageHeader icon={CreditCard} title="Plans" description="What clinics can pay for." />
      <div className="grid items-start gap-6 *:min-w-0 lg:grid-cols-[1.4fr_1fr]">
        <Card title="Your plans" icon={CreditCard}>
          <div className="space-y-4">
            <Notice tone="warning">New limits apply at once to every clinic on the plan. Nobody loses access, but a full clinic cannot add people. A new price applies from the next payment you record.</Notice>
            <ul className="divide-y divide-line">
              {plans.map((plan) => (
                <li key={plan.id} className="space-y-3 py-4">
                  <div>
                    <p className="flex flex-wrap items-center gap-2 font-semibold">{plan.name}{plan.active ? null : <StatusBadge tone="neutral" label="Not offered" />}</p>
                    <p className="text-muted">{plan.billing_interval === "trial" ? `Free for ${plan.trial_days} days` : `${formatMoney(plan.price_minor)} ${INTERVAL_LABELS[plan.billing_interval]}`}: {describeLimits(plan.limits)}</p>
                  </div>
                  <Disclosure label={`Change ${plan.name}`}><PlanForm key={JSON.stringify(plan)} values={toValues(plan)} /></Disclosure>
                </li>
              ))}
            </ul>
          </div>
        </Card>
        <Card title="Add a plan" icon={Plus} accent="var(--color-teal)"><PlanForm values={NEW_PLAN} /></Card>
      </div>
    </>
  );
}
