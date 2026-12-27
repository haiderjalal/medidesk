"use client";

import { useState, type ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { CheckboxField, SelectField } from "@/components/ui/field";
import { addWalkInAction } from "@/features/appointments/actions/appointment.actions";
import { PatientPicker, type PickedPatient } from "@/features/patients/components/PatientPicker";
import { useActionRunner } from "@/hooks/useActionRunner";
import type { ActionResult } from "@/types/action";

export function WalkInForm({ clinicId, doctors }: { clinicId: string; doctors: { id: string; name: string }[] }): ReactElement {
  const [patient, setPatient] = useState<PickedPatient | null>(null);
  const [doctorId, setDoctorId] = useState(doctors[0]?.id ?? "");
  const [isUrgent, setIsUrgent] = useState(false);
  const [added, setAdded] = useState<string | null>(null);
  const { run, isPending, error } = useActionRunner();
  const submit = () => {
    if (!patient) return;
    run(async (): Promise<ActionResult<unknown>> => {
      const result = await addWalkInAction({ clinicId, patientId: patient.id, doctorId, isUrgent });
      if (result.success) setAdded(`${patient.name} has token ${result.data.token}.`);
      return result;
    }, () => {
      setPatient(null);
      setIsUrgent(false);
    });
  };
  return (
    <div className="space-y-4">
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {added && !error ? <Notice tone="success">{added}</Notice> : null}
      <PatientPicker clinicId={clinicId} value={patient} onChange={(next) => { setPatient(next); if (next) setAdded(null); }} />
      <SelectField label="Doctor" value={doctorId} onChange={(event) => setDoctorId(event.target.value)}>
        {doctors.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </SelectField>
      <CheckboxField label="Urgent" hint="Goes to the top of the list. The token number stays in order." checked={isUrgent} onChange={(event) => setIsUrgent(event.target.checked)} />
      <Button disabled={isPending || !patient || !doctorId} onClick={submit}>{isPending ? "Adding…" : "Give a token"}</Button>
    </div>
  );
}
