"use client";

import { useState, type ReactElement } from "react";

import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { Button } from "@/components/ui/button";
import type { QueueStatus } from "@/features/appointments/status";

const STEPS: Record<QueueStatus, [status: QueueStatus, label: string][]> = {
  waiting: [["called", "Call"], ["in_progress", "Start"], ["left", "Left"]],
  called: [["in_progress", "Start"], ["waiting", "Back to waiting"], ["left", "Left"]],
  in_progress: [["completed", "Finish"]],
  completed: [],
  left: [],
};

interface QueueActionsProps {
  status: QueueStatus;
  name: string;
  hasAppointment: boolean;
  /** Blocks a double click from also taking the step that appears in the same place. */
  isSaving: boolean;
  onChange: (status: QueueStatus) => void;
}

export function QueueActions({ status, name, hasAppointment, isSaving, onChange }: QueueActionsProps): ReactElement {
  const [isLeaving, setIsLeaving] = useState(false);
  const confirmLeft = () => {
    setIsLeaving(false);
    onChange("left");
  };
  return (
    <div className="flex flex-wrap gap-1.5">
      {STEPS[status].map(([next, label], index) => (
        <Button key={next} variant={index === 0 ? "primary" : "ghost"} disabled={isSaving} aria-label={`${label}: ${name}`} onClick={() => (next === "left" ? setIsLeaving(true) : onChange(next))}>{label}</Button>
      ))}
      <ConfirmationDialog open={isLeaving} onOpenChange={setIsLeaving} title={`Has ${name} left?`} description={hasAppointment ? "They leave the queue and their appointment is cancelled." : "They leave the queue. If they return, give them a new token."} confirmLabel="Yes, they left" isPending={isSaving} onConfirm={confirmLeft} />
    </div>
  );
}
