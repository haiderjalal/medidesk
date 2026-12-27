"use client";

import { useState, type ReactElement } from "react";
import { useWatch } from "react-hook-form";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { CheckboxField, SelectField, TextField } from "@/components/ui/field";
import { addExceptionAction } from "@/features/availability/actions/availability.actions";
import { exceptionSchema } from "@/features/availability/schemas/availabilitySchemas";
import { useActionForm } from "@/hooks/useActionForm";

interface ExceptionFormProps {
  clinicId: string;
  doctorId: string;
  canCloseClinic: boolean;
}

export function ExceptionForm({ clinicId, doctorId, canCloseClinic }: ExceptionFormProps): ReactElement {
  const [affected, setAffected] = useState<number | null>(null);
  const { form, submit, isPending, formError } = useActionForm({
    schema: exceptionSchema,
    defaultValues: { clinicId, doctorId, kind: "leave", firstDay: "", lastDay: "", allDay: true, startTime: "", endTime: "", note: "" },
    action: addExceptionAction,
    onSuccess: (result) => {
      form.reset();
      setAffected(result.affected);
    },
  });
  const { errors } = form.formState;
  const allDay = useWatch({ control: form.control, name: "allDay" });
  return (
    <form method="post" onSubmit={submit} onChange={() => setAffected(null)} noValidate className="space-y-4">
      {formError ? <Notice tone="danger">{formError}</Notice> : null}
      {affected === 0 ? <Notice tone="success">Saved.</Notice> : null}
      {affected ? <Notice tone="warning">{`Saved, but ${affected} booked ${affected === 1 ? "appointment falls" : "appointments fall"} in this time. Nothing was cancelled: please move or cancel them and tell the patients.`}</Notice> : null}
      <div className="grid gap-4 sm:grid-cols-3">
        <SelectField label="Type" {...form.register("kind", { onChange: (event: { target: { value: string } }) => { if (event.target.value === "extra_hours") form.setValue("allDay", false); } })}>
          <option value="leave">Leave</option>
          <option value="extra_hours">Extra working hours</option>
          {canCloseClinic ? <option value="holiday">Clinic holiday (everyone)</option> : null}
        </SelectField>
        <TextField label="First day" type="date" error={errors.firstDay?.message} {...form.register("firstDay", { onChange: (event: { target: { value: string } }) => { if (!form.getValues("lastDay")) form.setValue("lastDay", event.target.value); } })} />
        <TextField label="Last day" type="date" error={errors.lastDay?.message} {...form.register("lastDay")} />
      </div>
      <CheckboxField label="All day" {...form.register("allDay")} />
      {allDay ? (errors.startTime ? <p role="alert" className="text-danger-text">{errors.startTime.message}</p> : null) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="From" type="time" error={errors.startTime?.message} {...form.register("startTime")} />
          <TextField label="To" type="time" error={errors.endTime?.message} {...form.register("endTime")} />
        </div>
      )}
      <TextField label="Note (optional)" autoComplete="off" hint="Everyone who works here can read this." error={errors.note?.message} {...form.register("note")} />
      <Button type="submit" disabled={isPending}>{isPending ? "Saving…" : "Add"}</Button>
    </form>
  );
}
