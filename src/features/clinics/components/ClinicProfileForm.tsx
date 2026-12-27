"use client";

import { useState, type ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { updateClinicProfileAction } from "@/features/clinics/actions/clinic.actions";
import { clinicProfileSchema, type ClinicProfileInput } from "@/features/clinics/schemas/clinicSchemas";
import { useActionForm } from "@/hooks/useActionForm";

export function ClinicProfileForm({ values, isDisabled }: { values: ClinicProfileInput; isDisabled: boolean }): ReactElement {
  const [isSaved, setIsSaved] = useState(false);
  const { form, submit, isPending, formError } = useActionForm({
    schema: clinicProfileSchema,
    defaultValues: values,
    action: updateClinicProfileAction,
    onSuccess: () => setIsSaved(true),
  });
  const { errors } = form.formState;
  return (
    <form method="post" onSubmit={submit} onChange={() => setIsSaved(false)} noValidate>
      <fieldset disabled={isDisabled} className="space-y-4">
        {formError ? <Notice tone="danger">{formError}</Notice> : null}
        {isSaved && !formError ? <Notice tone="success">Clinic details saved.</Notice> : null}
        <TextField label="Clinic name" error={errors.name?.message} {...form.register("name")} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Email" type="email" error={errors.email?.message} {...form.register("email")} />
          <TextField label="Phone" type="tel" error={errors.phone?.message} {...form.register("phone")} />
        </div>
        <TextField label="Address" error={errors.address?.message} {...form.register("address")} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="City" error={errors.city?.message} {...form.register("city")} />
          <TextField label="Province" error={errors.province?.message} {...form.register("province")} />
        </div>
        <Button type="submit" disabled={isPending}>{isPending ? "Saving…" : "Save changes"}</Button>
      </fieldset>
    </form>
  );
}
