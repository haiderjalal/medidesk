"use client";

import type { ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/field";
import { addAllergyAction, addHistoryEntryAction, addMedicationAction } from "@/features/patients/actions/record.actions";
import { HISTORY_LABELS, SEVERITY_LABELS } from "@/features/patients/labels";
import { allergySchema, historyEntrySchema, medicationSchema } from "@/features/patients/schemas/patientSchemas";
import { useActionForm } from "@/hooks/useActionForm";

interface PatientRef {
  clinicId: string;
  patientId: string;
}

export function AllergyForm({ clinicId, patientId }: PatientRef): ReactElement {
  const { form, submit, isPending, formError } = useActionForm({
    schema: allergySchema,
    defaultValues: { clinicId, patientId, substance: "", reaction: "", severity: "unknown" },
    action: addAllergyAction,
    onSuccess: () => form.reset(),
  });
  const { errors } = form.formState;
  return (
    <form method="post" onSubmit={submit} noValidate className="space-y-4">
      {formError ? <Notice tone="danger">{formError}</Notice> : null}
      <div className="grid gap-4 sm:grid-cols-3">
        <TextField label="Allergic to" autoComplete="off" error={errors.substance?.message} {...form.register("substance")} />
        <TextField label="Reaction (optional)" autoComplete="off" error={errors.reaction?.message} {...form.register("reaction")} />
        <SelectField label="Severity" {...form.register("severity")}>
          {Object.entries(SEVERITY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </SelectField>
      </div>
      <Button type="submit" disabled={isPending}>{isPending ? "Saving…" : "Record allergy"}</Button>
    </form>
  );
}

export function MedicationForm({ clinicId, patientId }: PatientRef): ReactElement {
  const { form, submit, isPending, formError } = useActionForm({
    schema: medicationSchema,
    defaultValues: { clinicId, patientId, name: "", dosage: "", startedOn: "" },
    action: addMedicationAction,
    onSuccess: () => form.reset(),
  });
  const { errors } = form.formState;
  return (
    <form method="post" onSubmit={submit} noValidate className="space-y-4">
      {formError ? <Notice tone="danger">{formError}</Notice> : null}
      <div className="grid gap-4 sm:grid-cols-3">
        <TextField label="Medicine" autoComplete="off" error={errors.name?.message} {...form.register("name")} />
        <TextField label="Dose (optional)" autoComplete="off" placeholder="500 mg twice a day" error={errors.dosage?.message} {...form.register("dosage")} />
        <TextField label="Started (optional)" type="date" error={errors.startedOn?.message} {...form.register("startedOn")} />
      </div>
      <Button type="submit" disabled={isPending}>{isPending ? "Saving…" : "Record medicine"}</Button>
    </form>
  );
}

export function HistoryForm({ clinicId, patientId }: PatientRef): ReactElement {
  const { form, submit, isPending, formError } = useActionForm({
    schema: historyEntrySchema,
    defaultValues: { clinicId, patientId, category: "condition", description: "", onset: "" },
    action: addHistoryEntryAction,
    onSuccess: () => form.reset(),
  });
  const { errors } = form.formState;
  return (
    <form method="post" onSubmit={submit} noValidate className="space-y-4">
      {formError ? <Notice tone="danger">{formError}</Notice> : null}
      <div className="grid gap-4 sm:grid-cols-[12rem_1fr_12rem]">
        <SelectField label="Type" {...form.register("category")}>
          {Object.entries(HISTORY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </SelectField>
        <TextField label="Description" autoComplete="off" error={errors.description?.message} {...form.register("description")} />
        <TextField label="Since (optional)" autoComplete="off" placeholder="2015" error={errors.onset?.message} {...form.register("onset")} />
      </div>
      <Button type="submit" disabled={isPending}>{isPending ? "Saving…" : "Add to history"}</Button>
    </form>
  );
}
