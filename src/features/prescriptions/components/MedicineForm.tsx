"use client";

import { useRouter } from "next/navigation";
import type { ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { addMedicineAction } from "@/features/prescriptions/actions/prescription.actions";
import { medicineSchema } from "@/features/prescriptions/schemas/prescriptionSchemas";
import { useActionForm } from "@/hooks/useActionForm";

export function MedicineForm({ clinicId }: { clinicId: string }): ReactElement {
  const router = useRouter();
  const { form, submit, isPending, formError } = useActionForm({
    schema: medicineSchema,
    defaultValues: { clinicId, name: "", strength: "" },
    action: addMedicineAction,
    onSuccess: () => {
      form.reset();
      form.setFocus("name");
      router.refresh();
    },
  });
  const { errors, isSubmitSuccessful } = form.formState;
  return (
    <form method="post" onSubmit={submit} noValidate className="space-y-4">
      {formError ? <Notice tone="danger">{formError}</Notice> : isSubmitSuccessful ? <Notice tone="success">Added.</Notice> : null}
      <div className="grid items-start gap-4 sm:grid-cols-[1fr_10rem_auto]">
        <TextField label="Name" autoComplete="off" error={errors.name?.message} {...form.register("name")} />
        <TextField label="Strength (optional)" autoComplete="off" placeholder="500 mg" error={errors.strength?.message} {...form.register("strength")} />
        <Button type="submit" className="sm:mt-6.5" disabled={isPending}>{isPending ? "Adding…" : "Add"}</Button>
      </div>
    </form>
  );
}
