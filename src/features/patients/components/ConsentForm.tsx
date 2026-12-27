"use client";

import type { ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/field";
import { addConsentAction } from "@/features/patients/actions/patient.actions";
import { CONSENT_LABELS, CONSENT_METHODS } from "@/features/patients/labels";
import { consentSchema } from "@/features/patients/schemas/patientSchemas";
import { useActionForm } from "@/hooks/useActionForm";

export function ConsentForm({ clinicId, patientId }: { clinicId: string; patientId: string }): ReactElement {
  const { form, submit, isPending, formError } = useActionForm({
    schema: consentSchema,
    defaultValues: { clinicId, patientId, type: "treatment", version: "", given: "yes", method: "written" },
    action: addConsentAction,
    onSuccess: () => form.reset(),
  });
  return (
    <form method="post" onSubmit={submit} noValidate className="space-y-4">
      {formError ? <Notice tone="danger">{formError}</Notice> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField label="Consent for" {...form.register("type")}>
          {Object.entries(CONSENT_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </SelectField>
        <SelectField label="Decision" {...form.register("given")}>
          <option value="yes">Given</option>
          <option value="no">Refused or withdrawn</option>
        </SelectField>
        <SelectField label="How" {...form.register("method")}>
          {Object.entries(CONSENT_METHODS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </SelectField>
        <TextField label="Form or wording used" hint="So you can tell later exactly what they agreed to." placeholder="Consent form, January 2027" error={form.formState.errors.version?.message} {...form.register("version")} />
      </div>
      <Button type="submit" disabled={isPending}>{isPending ? "Saving…" : "Record consent"}</Button>
    </form>
  );
}
