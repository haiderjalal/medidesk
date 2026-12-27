"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { CheckboxField, TextField } from "@/components/ui/field";
import { saveLocationAction } from "@/features/clinics/actions/setup.actions";
import { locationSchema, type LocationInput } from "@/features/clinics/schemas/setupSchemas";
import { useActionForm } from "@/hooks/useActionForm";

export function LocationForm({ values }: { values: LocationInput }): ReactElement {
  const router = useRouter();
  const [isSaved, setIsSaved] = useState(false);
  const { form, submit, isPending, formError } = useActionForm({
    schema: locationSchema,
    defaultValues: values,
    action: saveLocationAction,
    onSuccess: () => {
      if (!values.locationId) form.reset();
      setIsSaved(true);
      router.refresh();
    },
  });
  const { errors } = form.formState;
  return (
    <form method="post" onSubmit={submit} onChange={() => setIsSaved(false)} noValidate className="space-y-4">
      {formError ? <Notice tone="danger">{formError}</Notice> : null}
      {isSaved && !formError ? <Notice tone="success">Location saved.</Notice> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Name" error={errors.name?.message} {...form.register("name")} />
        <TextField label="Phone (optional)" type="tel" error={errors.phone?.message} {...form.register("phone")} />
      </div>
      <TextField label="Address (optional)" error={errors.address?.message} {...form.register("address")} />
      {values.locationId ? <CheckboxField label="In use" hint="Clear this when the location closes. Its records are kept." {...form.register("active")} /> : null}
      <Button type="submit" disabled={isPending}>{isPending ? "Saving…" : values.locationId ? "Save location" : "Add location"}</Button>
    </form>
  );
}
