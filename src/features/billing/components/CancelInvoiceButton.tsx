"use client";

import { Ban } from "lucide-react";
import { useState, type ReactElement } from "react";

import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { voidInvoiceAction } from "@/features/billing/actions/billing.actions";
import { useActionRunner } from "@/hooks/useActionRunner";

export function CancelInvoiceButton({ clinicId, invoiceId }: { clinicId: string; invoiceId: string }): ReactElement {
  const [isAsking, setIsAsking] = useState(false);
  const [reason, setReason] = useState("");
  const { run, isPending, error } = useActionRunner();
  const submit = () => run(async () => {
    const result = await voidInvoiceAction({ clinicId, invoiceId, reason });
    setIsAsking(false);
    return result;
  });
  return (
    <>
      <Button variant="outline" onClick={() => setIsAsking(true)}><Ban aria-hidden="true" />Cancel invoice</Button>
      {error ? <div className="basis-full"><Notice tone="danger">{error}</Notice></div> : null}
      <ConfirmationDialog
        open={isAsking}
        onOpenChange={setIsAsking}
        title="Cancel this invoice?"
        description="The patient no longer owes it. It stays in your records, marked as cancelled. This cannot be undone."
        confirmLabel="Cancel invoice"
        dismissLabel="Go back"
        isPending={isPending}
        isBlocked={reason.trim().length < 5}
        onConfirm={submit}
      >
        <TextField label="Reason" hint="At least 5 characters." autoComplete="off" maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} />
      </ConfirmationDialog>
    </>
  );
}
