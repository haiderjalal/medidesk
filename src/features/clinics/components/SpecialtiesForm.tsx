"use client";

import { useState, type ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { setClinicSpecialtiesAction } from "@/features/clinics/actions/setup.actions";
import { SpecialtyCard } from "@/features/clinics/components/SpecialtyCard";
import { clinicSpecialtiesSchema, type ClinicSpecialtiesInput } from "@/features/clinics/schemas/setupSchemas";
import { useActionForm } from "@/hooks/useActionForm";

interface SpecialtiesFormProps {
  values: ClinicSpecialtiesInput;
  specialties: { id: string; name: string }[];
  isDisabled: boolean;
}

export function SpecialtiesForm({ values, specialties, isDisabled }: SpecialtiesFormProps): ReactElement {
  const [isSaved, setIsSaved] = useState(false);
  const { form, submit, isPending, formError } = useActionForm({
    schema: clinicSpecialtiesSchema,
    defaultValues: values,
    action: setClinicSpecialtiesAction,
    onSuccess: () => setIsSaved(true),
  });
  return (
    <form method="post" onSubmit={submit} onChange={() => setIsSaved(false)} noValidate>
      {/* Not disabled while saving: React Hook Form drops disabled fields from the submission. */}
      <fieldset disabled={isDisabled} className="space-y-4">
        <legend className="sr-only">Specialties</legend>
        {formError ? <Notice tone="danger">{formError}</Notice> : null}
        {isSaved && !formError ? <Notice tone="success">Specialties saved.</Notice> : null}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {specialties.map(({ id, name }) => <SpecialtyCard key={id} label={name} value={id} {...form.register("specialtyIds")} />)}
        </div>
        <Button type="submit" disabled={isPending}>{isPending ? "Saving…" : "Save specialties"}</Button>
      </fieldset>
    </form>
  );
}
