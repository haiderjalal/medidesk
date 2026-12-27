"use client";

import { useState, type ReactElement } from "react";

import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { setPatientStatusAction } from "@/features/patients/actions/patient.actions";
import type { Patient } from "@/features/patients/repositories/patient.repository";
import { useActionRunner } from "@/hooks/useActionRunner";

const PROMPTS = {
  archived: { title: "Archive this patient?", description: "They leave the active list. Nothing is deleted, and you can restore them at any time.", confirmLabel: "Archive" },
  deceased: { title: "Mark this patient as deceased?", description: "They leave the active list and cannot be booked. The record is kept, and you can undo this.", confirmLabel: "Mark as deceased" },
} as const;

export function PatientStatusActions({ clinicId, patientId, status }: { clinicId: string; patientId: string; status: Patient["status"] }): ReactElement {
  const [asking, setAsking] = useState<keyof typeof PROMPTS | null>(null);
  const { run, isPending, error } = useActionRunner();
  const change = (next: Patient["status"]) => run(() => setPatientStatusAction({ clinicId, patientId, status: next }), () => setAsking(null));
  return (
    <div className="space-y-3">
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <div className="flex flex-wrap gap-2">
        {status === "active" ? (
          <>
            <Button variant="outline" onClick={() => setAsking("archived")}>Archive</Button>
            <Button variant="outline" onClick={() => setAsking("deceased")}>Mark as deceased</Button>
          </>
        ) : (
          <Button variant="outline" disabled={isPending} onClick={() => change("active")}>{isPending ? "Working…" : "Restore to active"}</Button>
        )}
      </div>
      {asking ? <ConfirmationDialog open onOpenChange={(open) => { if (!open) setAsking(null); }} {...PROMPTS[asking]} isPending={isPending} onConfirm={() => change(asking)} /> : null}
    </div>
  );
}
