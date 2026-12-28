"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { CheckboxField, SelectField, TextField } from "@/components/ui/field";
import { registerPatientAction, updatePatientAction } from "@/features/patients/actions/patient.actions";
import { DuplicateWarning } from "@/features/patients/components/DuplicateWarning";
import { GENDER_LABELS } from "@/features/patients/labels";
import type { DuplicateCandidate } from "@/features/patients/repositories/patient.repository";
import { registerPatientSchema, type RegisterPatientInput } from "@/features/patients/schemas/patientSchemas";
import type { RegistrationResult } from "@/features/patients/services/registration.service";
import { useActionForm } from "@/hooks/useActionForm";
import type { ActionResult } from "@/types/action";

interface PatientFormProps {
  /** Set when editing. Registration also checks for duplicates and takes a CNIC. */
  patientId?: string;
  values: RegisterPatientInput;
  /** The online request this person sent. Registering goes back to it. */
  bookingRequestId?: string;
}

export function PatientForm({ patientId, values, bookingRequestId }: PatientFormProps): ReactElement {
  const router = useRouter();
  const [candidates, setCandidates] = useState<DuplicateCandidate[]>([]);
  const { form, submit, isPending, formError } = useActionForm({
    schema: registerPatientSchema,
    defaultValues: values,
    action: (input): Promise<ActionResult<RegistrationResult | undefined>> =>
      patientId ? updatePatientAction({ ...input, patientId }) : registerPatientAction(input),
    onSuccess: (result) => {
      if (result?.status === "duplicates") {
        setCandidates(result.candidates);
        return;
      }
      if (result && bookingRequestId) router.push(`/app/booking-requests/${bookingRequestId}?patient=${result.patientId}`);
      else router.push(`/app/patients/${result ? result.patientId : patientId}`);
    },
  });
  const { errors } = form.formState;

  const registerAnyway = async () => {
    form.setValue("confirmDuplicate", true);
    await submit();
    // Any later change must be checked for duplicates again.
    form.setValue("confirmDuplicate", false);
  };

  const fillBirthDate = (age: string) => {
    if (!/^[0-9]{1,3}$/.test(age) || Number(age) > 120) return;
    const date = new Date();
    date.setUTCFullYear(date.getUTCFullYear() - Number(age));
    form.setValue("dateOfBirth", date.toISOString().slice(0, 10), { shouldValidate: true });
    form.setValue("dobIsEstimated", true);
  };

  return (
    <form method="post" onSubmit={submit} onChange={() => setCandidates([])} noValidate className="space-y-5">
      {formError ? <Notice tone="danger">{formError}</Notice> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Full name" autoComplete="off" error={errors.fullName?.message} {...form.register("fullName")} />
        <SelectField label="Gender" error={errors.gender?.message} {...form.register("gender")}>
          {Object.entries(GENDER_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </SelectField>
        <TextField label="Phone (optional)" type="tel" autoComplete="off" hint="Family members can share one number." error={errors.phone?.message} {...form.register("phone")} />
        {patientId ? null : <TextField label="CNIC (optional)" inputMode="numeric" autoComplete="off" placeholder="35201-1234567-1" error={errors.cnic?.message} {...form.register("cnic")} />}
        <TextField label="Birth date (optional)" type="date" error={errors.dateOfBirth?.message} {...form.register("dateOfBirth")} />
        <TextField label="Or age in years" inputMode="numeric" maxLength={3} hint="Fills in an estimated birth date." onChange={(event) => fillBirthDate(event.target.value)} />
      </div>
      <CheckboxField label="The birth date is an estimate" {...form.register("dobIsEstimated")} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Address (optional)" autoComplete="off" error={errors.address?.message} {...form.register("address")} />
        <TextField label="City (optional)" autoComplete="off" error={errors.city?.message} {...form.register("city")} />
        <TextField label="Email (optional)" type="email" autoComplete="off" error={errors.email?.message} {...form.register("email")} />
      </div>
      {candidates.length > 0 ? <DuplicateWarning candidates={candidates} isPending={isPending} onRegisterAnyway={registerAnyway} /> : null}
      <Button type="submit" disabled={isPending}>{isPending ? "Saving…" : patientId ? "Save changes" : "Register patient"}</Button>
    </form>
  );
}
