"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { confirmBookingRequestAction, declineBookingRequestAction } from "@/features/onlineBooking/actions/onlineBooking.actions";
import { PatientPicker, type PickedPatient } from "@/features/patients/components/PatientPicker";
import { useActionRunner } from "@/hooks/useActionRunner";

interface BookingRequestDecisionProps {
  clinicId: string;
  requestId: string;
  initialPatient: PickedPatient | null;
  /** Records with the same phone or a similar name. */
  suggestions: PickedPatient[];
  canConfirm: boolean;
  canRegister: boolean;
  canDecline: boolean;
}

export function BookingRequestDecision({ clinicId, requestId, initialPatient, suggestions, canConfirm, canRegister, canDecline }: BookingRequestDecisionProps): ReactElement {
  const router = useRouter();
  const [patient, setPatient] = useState(initialPatient);
  const [reason, setReason] = useState("");
  const { run, isPending, error } = useActionRunner();
  const confirm = () => run(async () => {
    const result = await confirmBookingRequestAction({ clinicId, requestId, patientId: patient?.id });
    if (result.success) router.push(`/app/appointments/${result.data.appointmentId}`);
    return result;
  });
  return (
    <div className="space-y-6">
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {canConfirm ? (
        <div className="space-y-4">
          <h3 className="font-bold">Who is this?</h3>
          {!patient && suggestions.length > 0 ? (
            <ul className="divide-y divide-line rounded-xl border border-line px-4">
              {suggestions.map((suggestion) => (
                <li key={suggestion.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <p><span className="font-semibold">{suggestion.name}</span> <span className="text-muted">{suggestion.number}</span></p>
                  <Button variant="outline" onClick={() => setPatient(suggestion)}>Choose<span className="sr-only"> {suggestion.name}</span></Button>
                </li>
              ))}
            </ul>
          ) : null}
          <PatientPicker clinicId={clinicId} value={patient} onChange={setPatient} />
          <div className="flex flex-wrap gap-3">
            <Button disabled={isPending || !patient} onClick={confirm}>{isPending ? "Working…" : "Confirm appointment"}</Button>
            {!patient && canRegister ? <Button asChild variant="outline"><Link href={`/app/patients/new?request=${requestId}`}>Register a new patient</Link></Button> : null}
          </div>
        </div>
      ) : null}
      {canDecline ? (
        <div className="space-y-3 border-t border-line pt-5">
          <TextField label="Reason for declining (optional)" autoComplete="off" maxLength={300} hint="Only staff see this. The person is not told automatically, so please call them." value={reason} onChange={(event) => setReason(event.target.value)} />
          <Button variant="outline" disabled={isPending} onClick={() => run(() => declineBookingRequestAction({ clinicId, requestId, reason }), () => router.push("/app/booking-requests"))}>Decline request</Button>
        </div>
      ) : null}
    </div>
  );
}
