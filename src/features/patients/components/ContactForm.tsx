"use client";

import type { ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { CheckboxField, TextField } from "@/components/ui/field";
import { addContactAction } from "@/features/patients/actions/patient.actions";
import { contactSchema } from "@/features/patients/schemas/patientSchemas";
import { useActionForm } from "@/hooks/useActionForm";

export function ContactForm({ clinicId, patientId }: { clinicId: string; patientId: string }): ReactElement {
  const { form, submit, isPending, formError } = useActionForm({
    schema: contactSchema,
    defaultValues: { clinicId, patientId, name: "", relationship: "", phone: "", isEmergency: true, isGuardian: false },
    action: addContactAction,
    onSuccess: () => form.reset(),
  });
  const { errors } = form.formState;
  return (
    <form method="post" onSubmit={submit} noValidate className="space-y-4">
      {formError ? <Notice tone="danger">{formError}</Notice> : null}
      <div className="grid gap-4 sm:grid-cols-3">
        <TextField label="Name" autoComplete="off" error={errors.name?.message} {...form.register("name")} />
        <TextField label="Relationship" autoComplete="off" placeholder="Mother" error={errors.relationship?.message} {...form.register("relationship")} />
        <TextField label="Phone" type="tel" autoComplete="off" error={errors.phone?.message} {...form.register("phone")} />
      </div>
      <div className="flex flex-wrap gap-x-8 gap-y-3">
        <CheckboxField label="Emergency contact" {...form.register("isEmergency")} />
        <CheckboxField label="Guardian" hint="For a child or dependant." {...form.register("isGuardian")} />
      </div>
      <Button type="submit" disabled={isPending}>{isPending ? "Saving…" : "Add contact"}</Button>
    </form>
  );
}
