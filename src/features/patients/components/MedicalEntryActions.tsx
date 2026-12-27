"use client";

import { useState, type ReactElement } from "react";

import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { setMedicalStatusAction } from "@/features/patients/actions/record.actions";
import type { MedicalKind, MedicalStatusInput } from "@/features/patients/schemas/patientSchemas";
import { useActionRunner } from "@/hooks/useActionRunner";

interface MedicalEntryActionsProps {
  clinicId: string;
  patientId: string;
  kind: MedicalKind;
  entryId: string;
  name: string;
}

export function MedicalEntryActions({ name, ...entry }: MedicalEntryActionsProps): ReactElement {
  const [asking, setAsking] = useState<MedicalStatusInput["change"] | null>(null);
  const { run, isPending, error } = useActionRunner();
  const endLabel = entry.kind === "medication" ? "Stopped" : "Resolved";
  return (
    <div className="flex gap-1">
      <Button variant="ghost" aria-label={`${endLabel}: ${name}`} onClick={() => setAsking("ended")}>{endLabel}</Button>
      <Button variant="ghost" aria-label={`Recorded by mistake: ${name}`} onClick={() => setAsking("entered_in_error")}>Mistake</Button>
      {asking ? (
        <ConfirmationDialog
          open
          onOpenChange={(open) => { if (!open) setAsking(null); }}
          title={asking === "ended" ? `Mark ${name} as ${endLabel.toLowerCase()}?` : `Was ${name} recorded by mistake?`}
          description={asking === "ended" ? "It stays in the record as past information. This cannot be undone, but you can add it again." : "It stays in the record, marked as an error. To correct it, add a new entry."}
          confirmLabel={asking === "ended" ? `Mark as ${endLabel.toLowerCase()}` : "Mark as a mistake"}
          isPending={isPending}
          onConfirm={() => run(() => setMedicalStatusAction({ ...entry, change: asking }), () => setAsking(null))}
        >
          {error ? <Notice tone="danger">{error}</Notice> : null}
        </ConfirmationDialog>
      ) : null}
    </div>
  );
}
