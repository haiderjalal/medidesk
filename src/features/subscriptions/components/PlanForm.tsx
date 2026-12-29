"use client";

import { useState, type ReactElement } from "react";
import { useWatch } from "react-hook-form";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { CheckboxField, SelectField, TextField } from "@/components/ui/field";
import { savePlanAction } from "@/features/subscriptions/actions/subscription.actions";
import { savePlanSchema, type SavePlanInput } from "@/features/subscriptions/schemas/planSchemas";
import { useActionForm } from "@/hooks/useActionForm";

export function PlanForm({ values }: { values: SavePlanInput }): ReactElement {
  const [isSaved, setIsSaved] = useState(false);
  const { form, submit, isPending, formError } = useActionForm({
    schema: savePlanSchema,
    defaultValues: values,
    action: savePlanAction,
    onSuccess: () => {
      if (!values.planId) form.reset();
      setIsSaved(true);
    },
  });
  const { errors } = form.formState;
  const isTrial = useWatch({ control: form.control, name: "interval" }) === "trial";
  return (
    <form method="post" onSubmit={submit} onChange={() => setIsSaved(false)} noValidate className="space-y-4">
      {formError ? <Notice tone="danger">{formError}</Notice> : null}
      {isSaved && !formError ? <Notice tone="success">Plan saved.</Notice> : null}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(11rem,100%),1fr))] gap-4">
        <TextField label="Name" autoComplete="off" error={errors.name?.message} {...form.register("name")} />
        {isTrial ? <TextField label="Days" inputMode="numeric" autoComplete="off" error={errors.trialDays?.message} {...form.register("trialDays")} /> : (
          <>
            <TextField label="Price (Rs)" inputMode="decimal" autoComplete="off" error={errors.price?.message} {...form.register("price")} />
            {values.planId ? null : <SelectField label="Paid" {...form.register("interval")}><option value="month">Every month</option><option value="year">Every year</option></SelectField>}
          </>
        )}
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(11rem,100%),1fr))] gap-4">
        <TextField label="Most doctors" hint="Empty means no limit." inputMode="numeric" autoComplete="off" error={errors.maxDoctors?.message} {...form.register("maxDoctors")} />
        <TextField label="Most people in the team" hint="Doctors and the owner included." inputMode="numeric" autoComplete="off" error={errors.maxStaff?.message} {...form.register("maxStaff")} />
      </div>
      {values.planId && !isTrial ? <CheckboxField label="Offered" hint="Clear this to stop giving it to clinics. Clinics already on it keep it." {...form.register("active")} /> : null}
      <Button type="submit" disabled={isPending}>{isPending ? "Saving…" : values.planId ? "Save plan" : "Add plan"}</Button>
    </form>
  );
}
