"use client";

import { useState, type ReactElement } from "react";

import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { changeAppointmentStatusAction } from "@/features/appointments/actions/appointment.actions";
import type { AppointmentStatus } from "@/features/appointments/status";
import { useActionRunner } from "@/hooks/useActionRunner";

const LABELS: Partial<Record<AppointmentStatus, string>> = {
  confirmed: "Confirm", checked_in: "Check in", in_progress: "Start visit", completed: "Complete visit", no_show: "Mark no-show", cancelled: "Cancel appointment",
};

interface StatusActionsProps {
  clinicId: string;
  appointmentId: string;
  next: AppointmentStatus[];
}

export function StatusActions({ clinicId, appointmentId, next }: StatusActionsProps): ReactElement {
  const [asking, setAsking] = useState<"cancelled" | "no_show" | null>(null);
  const [reason, setReason] = useState("");
  const { run, isPending, error } = useActionRunner();
  const change = (status: AppointmentStatus) => run(() => changeAppointmentStatusAction({ clinicId, appointmentId, status, reason }), () => setAsking(null));
  return (
    <div className="space-y-3">
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <div className="flex flex-wrap gap-2">
        {next.map((status, index) => (
          <Button key={status} variant={index === 0 && status !== "cancelled" && status !== "no_show" ? "primary" : "outline"} disabled={isPending} onClick={() => (status === "cancelled" || status === "no_show" ? setAsking(status) : change(status))}>{LABELS[status]}</Button>
        ))}
      </div>
      {asking ? (
        <ConfirmationDialog
          open
          onOpenChange={(open) => { if (!open) setAsking(null); }}
          title={asking === "cancelled" ? "Cancel this appointment?" : "Mark as a no-show?"}
          description={asking === "cancelled" ? "The time becomes free for others. Please tell the patient, unless an email to them is listed afterwards." : "This records that the patient did not come. It cannot be undone."}
          confirmLabel={asking === "cancelled" ? "Cancel appointment" : "Mark no-show"}
          dismissLabel="Go back"
          isPending={isPending}
          onConfirm={() => change(asking)}
        >
          <TextField label="Reason (optional)" autoComplete="off" maxLength={300} value={reason} onChange={(event) => setReason(event.target.value)} />
        </ConfirmationDialog>
      ) : null}
    </div>
  );
}
