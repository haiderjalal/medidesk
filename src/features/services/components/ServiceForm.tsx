"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactElement } from "react";
import { useWatch } from "react-hook-form";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { CheckboxField, TextField } from "@/components/ui/field";
import { saveServiceAction } from "@/features/services/actions/service.actions";
import { serviceSchema, type ServiceInput } from "@/features/services/schemas/serviceSchema";
import { useActionForm } from "@/hooks/useActionForm";

interface ServiceFormProps {
  values: ServiceInput;
  doctors: { id: string; name: string }[];
}

export function ServiceForm({ values, doctors }: ServiceFormProps): ReactElement {
  const router = useRouter();
  const [isSaved, setIsSaved] = useState(false);
  const { form, submit, isPending, formError } = useActionForm({
    schema: serviceSchema,
    defaultValues: values,
    action: saveServiceAction,
    onSuccess: () => {
      if (!values.serviceId) form.reset();
      setIsSaved(true);
      router.refresh();
    },
  });
  const { errors } = form.formState;
  // Controlled, because a lone registered checkbox gives a single value instead of a list.
  const doctorIds = useWatch({ control: form.control, name: "doctorIds" });
  const toggleDoctor = (id: string, isChecked: boolean) => form.setValue("doctorIds", isChecked ? [...doctorIds, id] : doctorIds.filter((doctorId) => doctorId !== id));
  return (
    <form method="post" onSubmit={submit} onChange={() => setIsSaved(false)} noValidate className="space-y-4">
      {formError ? <Notice tone="danger">{formError}</Notice> : null}
      {isSaved && !formError ? <Notice tone="success">Service saved.</Notice> : null}
      <div className="grid gap-4 sm:grid-cols-[1fr_9rem_9rem]">
        <TextField label="Name" autoComplete="off" placeholder="Consultation" error={errors.name?.message} {...form.register("name")} />
        <TextField label="Minutes" inputMode="numeric" autoComplete="off" error={errors.durationMinutes?.message} {...form.register("durationMinutes")} />
        <TextField label="Fee (Rs)" inputMode="decimal" autoComplete="off" error={errors.fee?.message} {...form.register("fee")} />
      </div>
      <fieldset className="space-y-3">
        <legend className="mb-2 font-semibold">Doctors who offer it</legend>
        {doctors.length === 0 ? <p className="text-muted">No doctors yet. Add a doctor profile under Staff first.</p> : (
          <div className="grid gap-3 sm:grid-cols-2">
            {doctors.map((doctor) => <CheckboxField key={doctor.id} label={doctor.name} checked={doctorIds.includes(doctor.id)} onChange={(event) => toggleDoctor(doctor.id, event.target.checked)} />)}
          </div>
        )}
      </fieldset>
      {values.serviceId ? <CheckboxField label="Offered" hint="Clear this to stop new bookings. Existing appointments stay." {...form.register("active")} /> : null}
      <Button type="submit" disabled={isPending}>{isPending ? "Saving…" : values.serviceId ? "Save service" : "Add service"}</Button>
    </form>
  );
}
