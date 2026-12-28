"use client";

import { useState, type ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/field";
import { METHOD_LABELS } from "@/features/billing/labels";
import { setPlanAction } from "@/features/subscriptions/actions/subscription.actions";
import { addInterval, INTERVAL_LABELS } from "@/features/subscriptions/plan";
import type { Plan } from "@/features/subscriptions/repositories/subscription.repository";
import { setPlanSchema } from "@/features/subscriptions/schemas/planSchemas";
import { useActionForm } from "@/hooks/useActionForm";
import { formatMoney, toMoneyInput } from "@/lib/money";

interface SetPlanFormProps {
  clinicId: string;
  plans: Plan[];
  /** Paid time is added after this day: today, or the day the current paid time ends. */
  startsOn: string;
}

export function SetPlanForm({ clinicId, plans, startsOn }: SetPlanFormProps): ReactElement {
  const [isSaved, setIsSaved] = useState(false);
  const newValues = () => ({ clinicId, planId: "", expiresOn: "", paymentId: crypto.randomUUID(), amount: "", method: "bank_transfer" as const, reference: "", reason: "" });
  const { form, submit, isPending, formError } = useActionForm({
    schema: setPlanSchema,
    defaultValues: newValues(),
    action: setPlanAction,
    onSuccess: () => {
      form.reset(newValues());
      setIsSaved(true);
    },
  });
  const { errors } = form.formState;
  /** Suggests one interval at the plan's price. Both can be changed. */
  const suggest = (planId: string) => {
    const plan = plans.find(({ id }) => id === planId);
    if (!plan || plan.billing_interval === "trial") return;
    form.setValue("amount", toMoneyInput(plan.price_minor));
    form.setValue("expiresOn", addInterval(startsOn, plan.billing_interval));
  };
  return (
    <form method="post" onSubmit={submit} onChange={() => setIsSaved(false)} noValidate className="space-y-4">
      {formError ? <Notice tone="danger">{formError}</Notice> : null}
      {isSaved && !formError ? <Notice tone="success">Plan and payment saved.</Notice> : null}
      <SelectField label="Plan" error={errors.planId?.message} {...form.register("planId", { onChange: (event: { target: { value: string } }) => suggest(event.target.value) })}>
        <option value="">Choose one</option>
        {plans.map((plan) => <option key={plan.id} value={plan.id}>{plan.name}, {formatMoney(plan.price_minor)} {plan.billing_interval === "trial" ? "" : INTERVAL_LABELS[plan.billing_interval]}</option>)}
      </SelectField>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Paid (Rs)" hint="0 if nothing was paid." inputMode="decimal" autoComplete="off" error={errors.amount?.message} {...form.register("amount")} />
        <TextField label="Lasts until" type="date" error={errors.expiresOn?.message} {...form.register("expiresOn")} />
        <SelectField label="Method" {...form.register("method")}>{Object.entries(METHOD_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</SelectField>
        <TextField label="Transaction number" autoComplete="off" maxLength={80} error={errors.reference?.message} {...form.register("reference")} />
      </div>
      <TextField label="Note" hint="The clinic owner can see this in the audit log." autoComplete="off" error={errors.reason?.message} {...form.register("reason")} />
      <Button type="submit" disabled={isPending}>{isPending ? "Saving…" : "Save plan and payment"}</Button>
    </form>
  );
}
