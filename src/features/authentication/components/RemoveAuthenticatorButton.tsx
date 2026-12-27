"use client";

import { useState, type ReactElement } from "react";

import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { Button } from "@/components/ui/button";
import { removeAuthenticatorAction } from "@/features/authentication/actions/twoStep.actions";
import { useActionRunner } from "@/hooks/useActionRunner";

export function RemoveAuthenticatorButton({ factorId, isLast }: { factorId: string; isLast: boolean }): ReactElement {
  const [isOpen, setIsOpen] = useState(false);
  const { run, isPending, error } = useActionRunner();
  return (
    <>
      <Button variant="outline" onClick={() => setIsOpen(true)}>Remove</Button>
      <ConfirmationDialog
        open={isOpen}
        onOpenChange={setIsOpen}
        title="Remove this authenticator?"
        description={isLast ? "Two-step sign-in will be turned off, and your password alone will open your account." : "Its codes will stop working. Your other authenticator stays active."}
        confirmLabel="Remove"
        isPending={isPending}
        onConfirm={() => run(() => removeAuthenticatorAction({ factorId }), () => setIsOpen(false))}
      >
        {error ? <p role="alert" className="text-danger-text">{error}</p> : null}
      </ConfirmationDialog>
    </>
  );
}
