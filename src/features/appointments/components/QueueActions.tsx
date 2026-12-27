"use client";

import { useState, type ReactElement } from "react";

import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { Button } from "@/components/ui/button";
import { updateQueueEntryAction } from "@/features/appointments/actions/appointment.actions";
import type { QueueStatus } from "@/features/appointments/status";
import { useActionRunner } from "@/hooks/useActionRunner";

const STEPS: Record<QueueStatus, [status: QueueStatus, label: string][]> = {
  waiting: [["called", "Call"], ["in_progress", "Start"], ["left", "Left"]],
  called: [["in_progress", "Start"], ["waiting", "Back to waiting"], ["left", "Left"]],
  in_progress: [["completed", "Finish"]],
  completed: [],
  left: [],
};

interface QueueActionsProps {
  clinicId: string;
  entryId: string;
  status: QueueStatus;
  name: string;
  hasAppointment: boolean;
}

export function QueueActions({ clinicId, entryId, status, name, hasAppointment }: QueueActionsProps): ReactElement {
  const [isLeaving, setIsLeaving] = useState(false);
  const { run, isPending, error } = useActionRunner();
  const change = (next: QueueStatus) => run(() => updateQueueEntryAction({ clinicId, entryId, status: next }), () => setIsLeaving(false));
  return (
    <div>
      <div className="flex flex-wrap gap-1.5">
        {STEPS[status].map(([next, label], index) => (
          <Button key={next} variant={index === 0 ? "primary" : "ghost"} disabled={isPending} aria-label={`${label}: ${name}`} onClick={() => (next === "left" ? setIsLeaving(true) : change(next))}>{label}</Button>
        ))}
      </div>
      {error ? <p role="alert" className="mt-1 text-xs text-danger-text">{error}</p> : null}
      <ConfirmationDialog open={isLeaving} onOpenChange={setIsLeaving} title={`Has ${name} left?`} description={hasAppointment ? "They leave the queue and their appointment is cancelled." : "They leave the queue. If they return, give them a new token."} confirmLabel="Yes, they left" isPending={isPending} onConfirm={() => change("left")} />
    </div>
  );
}
