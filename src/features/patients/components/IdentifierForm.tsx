"use client";

import type { ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/field";
import { addIdentifierAction } from "@/features/patients/actions/patient.actions";
import { IDENTIFIER_LABELS } from "@/features/patients/labels";
import { identifierSchema } from "@/features/patients/schemas/patientSchemas";
import { useActionForm } from "@/hooks/useActionForm";

export function IdentifierForm({ clinicId, patientId }: { clinicId: string; patientId: string }): ReactElement {
  const { form, submit, isPending, formError } = useActionForm({
    schema: identifierSchema,
    defaultValues: { clinicId, patientId, type: "cnic", value: "" },
    action: addIdentifierAction,
    onSuccess: () => form.reset(),
  });
  return (
    <form method="post" onSubmit={submit} noValidate className="space-y-4">
      {formError ? <Notice tone="danger">{formError}</Notice> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField label="Type" {...form.register("type")}>
          {Object.entries(IDENTIFIER_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </SelectField>
        <TextField label="Number" autoComplete="off" error={form.formState.errors.value?.message} {...form.register("value")} />
      </div>
      <Button type="submit" disabled={isPending}>{isPending ? "Saving…" : "Add ID number"}</Button>
    </form>
  );
}
