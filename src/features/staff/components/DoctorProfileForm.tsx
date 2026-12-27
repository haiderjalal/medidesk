"use client";

import { useState, type ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { CheckboxField, SelectField, TextField } from "@/components/ui/field";
import { saveDoctorProfileAction } from "@/features/staff/actions/doctorProfile.actions";
import { doctorProfileSchema, type DoctorProfileInput } from "@/features/staff/schemas/doctorProfileSchema";
import { useActionForm } from "@/hooks/useActionForm";

interface DoctorProfileFormProps {
  values: DoctorProfileInput;
  specialties: { id: string; name: string }[];
  isDisabled: boolean;
}

export function DoctorProfileForm({ values, specialties, isDisabled }: DoctorProfileFormProps): ReactElement {
  const [isSaved, setIsSaved] = useState(false);
  const { form, submit, isPending, formError } = useActionForm({
    schema: doctorProfileSchema,
    defaultValues: values,
    action: saveDoctorProfileAction,
    onSuccess: () => setIsSaved(true),
  });
  const { errors } = form.formState;
  return (
    <form method="post" onSubmit={submit} onChange={() => setIsSaved(false)} noValidate>
      <fieldset disabled={isDisabled} className="space-y-4">
        <legend className="sr-only">Doctor details</legend>
        {formError ? <Notice tone="danger">{formError}</Notice> : null}
        {isSaved && !formError ? <Notice tone="success">Doctor details saved.</Notice> : null}
        <CheckboxField label="Sees patients at this clinic" hint="Needed to sign notes and prescriptions, together with the signing permissions." {...form.register("active")} />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField label="Specialty" error={errors.specialtyId?.message} {...form.register("specialtyId")}>
            <option value="">Not specified</option>
            {specialties.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </SelectField>
          <TextField label="Registration number" hint="MediDesk does not verify this number." error={errors.registrationNumber?.message} {...form.register("registrationNumber")} />
        </div>
        <TextField label="Qualifications" error={errors.qualifications?.message} {...form.register("qualifications")} />
        <Button type="submit" disabled={isPending}>{isPending ? "Saving…" : "Save doctor details"}</Button>
      </fieldset>
    </form>
  );
}
