"use client";

import { useRouter } from "next/navigation";
import type { ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { CheckboxField, TextField } from "@/components/ui/field";
import { createClinicAction } from "@/features/clinics/actions/clinic.actions";
import { createClinicSchema } from "@/features/clinics/schemas/clinicSchemas";
import { slugify } from "@/features/clinics/slugify";
import { useActionForm } from "@/hooks/useActionForm";

export function OnboardingForm(): ReactElement {
  const router = useRouter();
  const { form, submit, isPending, formError } = useActionForm({
    schema: createClinicSchema,
    defaultValues: { name: "", slug: "", phone: "", city: "", ownerIsDoctor: false },
    action: createClinicAction,
    onSuccess: () => router.replace("/app/dashboard"),
  });
  const { errors, dirtyFields } = form.formState;
  return (
    <form method="post" onSubmit={submit} noValidate className="space-y-4">
      {formError ? <Notice tone="danger">{formError}</Notice> : null}
      <TextField
        label="Clinic name"
        error={errors.name?.message}
        {...form.register("name", {
          onChange: (event: { target: { value: string } }) => {
            if (!dirtyFields.slug) form.setValue("slug", slugify(event.target.value));
          },
        })}
      />
      <TextField label="Web address" hint="Used in your public clinic page. It cannot be changed later." error={errors.slug?.message} {...form.register("slug")} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Phone (optional)" type="tel" error={errors.phone?.message} {...form.register("phone")} />
        <TextField label="City (optional)" error={errors.city?.message} {...form.register("city")} />
      </div>
      <CheckboxField label="I also see patients as a doctor" hint="This lets you sign notes and prescriptions." {...form.register("ownerIsDoctor")} />
      <Button type="submit" className="w-full" disabled={isPending}>{isPending ? "Creating clinic…" : "Create clinic"}</Button>
    </form>
  );
}
