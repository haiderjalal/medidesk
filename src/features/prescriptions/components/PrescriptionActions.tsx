"use client";

import { Printer } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactElement } from "react";

import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { CheckboxField, TextField } from "@/components/ui/field";
import { voidPrescriptionAction } from "@/features/prescriptions/actions/prescription.actions";

export function PrescriptionActions({ clinicId, prescriptionId, canVoid }: { clinicId: string; prescriptionId: string; canVoid: boolean }): ReactElement {
  const router = useRouter();
  const [isAsking, setIsAsking] = useState(false);
  const [reason, setReason] = useState("");
  const [replace, setReplace] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const submit = () => startTransition(async () => {
    const result = await voidPrescriptionAction({ clinicId, prescriptionId, reason, replace }).catch(() => null);
    setIsAsking(false);
    if (!result?.success) setError(result?.message ?? "Could not reach the server. Reload the page to see whether this worked.");
    else if (result.data.replacementId) router.push(`/app/prescriptions/${result.data.replacementId}`);
  });
  return (
    <div className="space-y-3 print:hidden">
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => window.print()}><Printer aria-hidden="true" />Print or save as PDF</Button>
        {canVoid ? <Button variant="outline" onClick={() => setIsAsking(true)}>Void</Button> : null}
      </div>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <ConfirmationDialog
        open={isAsking}
        onOpenChange={setIsAsking}
        title="Void this prescription?"
        description="It stays in the record, marked as void. This cannot be undone. Tell the patient not to use a printed copy."
        confirmLabel="Void prescription"
        dismissLabel="Go back"
        isPending={isPending}
        isBlocked={reason.trim().length < 5}
        onConfirm={submit}
      >
        <div className="space-y-4">
          <TextField label="Reason" hint="At least 5 characters." autoComplete="off" maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} />
          <CheckboxField label="Write a corrected one" hint="Opens a draft with the same medicines." checked={replace} onChange={(event) => setReplace(event.target.checked)} />
        </div>
      </ConfirmationDialog>
    </div>
  );
}
