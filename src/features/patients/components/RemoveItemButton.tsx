"use client";

import { useState, type ReactElement } from "react";

import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { removeContactAction, removeIdentifierAction } from "@/features/patients/actions/patient.actions";
import { useActionRunner } from "@/hooks/useActionRunner";

interface RemoveItemButtonProps {
  kind: "contact" | "identifier";
  /** Names the item, for people who cannot see which row the button is in. */
  label: string;
  item: { clinicId: string; patientId: string; itemId: string };
}

export function RemoveItemButton({ kind, label, item }: RemoveItemButtonProps): ReactElement {
  const [isOpen, setIsOpen] = useState(false);
  const { run, isPending, error } = useActionRunner();
  return (
    <>
      <Button variant="ghost" aria-label={`Remove ${label}`} onClick={() => setIsOpen(true)}>Remove</Button>
      <ConfirmationDialog
        open={isOpen}
        onOpenChange={setIsOpen}
        title={`Remove ${label}?`}
        description="It will no longer be shown on this record."
        confirmLabel="Remove"
        isPending={isPending}
        onConfirm={() => run(() => (kind === "contact" ? removeContactAction(item) : removeIdentifierAction(item)), () => setIsOpen(false))}
      >
        {error ? <Notice tone="danger">{error}</Notice> : null}
      </ConfirmationDialog>
    </>
  );
}
