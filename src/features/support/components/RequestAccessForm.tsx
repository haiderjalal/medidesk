"use client";

import type { ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/field";
import { requestAccessAction } from "@/features/support/actions/platformSupport.actions";
import { ACCESS_HOURS } from "@/features/support/labels";
import { requestAccessSchema } from "@/features/support/schemas/supportSchemas";
import { useActionForm } from "@/hooks/useActionForm";

export function RequestAccessForm({ clinicId }: { clinicId: string }): ReactElement {
  const { form, submit, isPending, formError } = useActionForm({ schema: requestAccessSchema, defaultValues: { clinicId, hours: "4", reason: "" }, action: requestAccessAction });
  return (
    <form method="post" onSubmit={submit} noValidate className="space-y-4">
      {formError ? <Notice tone="danger">{formError}</Notice> : null}
      <TextField label="Why you need it" hint="The owner reads this before deciding." autoComplete="off" error={form.formState.errors.reason?.message} {...form.register("reason")} />
      <SelectField label="For how long" {...form.register("hours")}>{ACCESS_HOURS.map((hours) => <option key={hours} value={String(hours)}>{hours} {hours === 1 ? "hour" : "hours"}</option>)}</SelectField>
      <Button type="submit" disabled={isPending}>{isPending ? "Sending…" : "Ask the owner"}</Button>
    </form>
  );
}
