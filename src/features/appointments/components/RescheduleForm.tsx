"use client";

import { useCallback, useState, type ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { listOpenSlotsAction, rescheduleAppointmentAction } from "@/features/appointments/actions/appointment.actions";
import { SlotPicker } from "@/features/appointments/components/SlotPicker";
import { useActionRunner } from "@/hooks/useActionRunner";

interface RescheduleFormProps {
  clinicId: string;
  appointmentId: string;
  doctorId: string;
  serviceId: string;
  timezone: string;
  today: string;
}

export function RescheduleForm({ clinicId, appointmentId, doctorId, serviceId, timezone, today }: RescheduleFormProps): ReactElement {
  const [startsAt, setStartsAt] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [version, setVersion] = useState(0);
  const [isMoved, setIsMoved] = useState(false);
  const { run, isPending, error } = useActionRunner();
  const loadSlots = useCallback((slots: { doctorId: string; serviceId: string; from: string }) => listOpenSlotsAction({ clinicId, ...slots, ignoreAppointmentId: appointmentId }), [clinicId, appointmentId]);
  const submit = () => run(async () => {
    const result = await rescheduleAppointmentAction({ clinicId, appointmentId, startsAt, reason });
    setStartsAt(null);
    setVersion((current) => current + 1);
    setIsMoved(result.success);
    return result;
  });
  return (
    <div className="space-y-4">
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {isMoved ? <Notice tone="success">Appointment moved. Please tell the patient, unless an email to them is listed on this page.</Notice> : null}
      <SlotPicker loadSlots={loadSlots} doctorId={doctorId} serviceId={serviceId} timezone={timezone} today={today} version={version} value={startsAt} onChange={setStartsAt} />
      <TextField label="Reason (optional)" autoComplete="off" maxLength={300} value={reason} onChange={(event) => setReason(event.target.value)} />
      <Button disabled={isPending || !startsAt} onClick={submit}>{isPending ? "Moving…" : "Move appointment"}</Button>
    </div>
  );
}
