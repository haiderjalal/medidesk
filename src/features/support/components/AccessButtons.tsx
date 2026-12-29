"use client";

import { useState, type ReactElement } from "react";

import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { endMyAccessAction } from "@/features/support/actions/platformSupport.actions";
import { decideAccessAction, endAccessAction } from "@/features/support/actions/support.actions";
import { useActionRunner } from "@/hooks/useActionRunner";

interface DecideAccessButtonsProps {
  clinicId: string;
  grantId: string;
  adminName: string;
  hours: number;
}

export function DecideAccessButtons({ clinicId, grantId, adminName, hours }: DecideAccessButtonsProps): ReactElement {
  const [isAsking, setIsAsking] = useState(false);
  const { run, isPending, error } = useActionRunner();
  const decide = (approve: boolean) => run(async () => {
    const result = await decideAccessAction({ clinicId, grantId, approve });
    setIsAsking(false);
    return result;
  });
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button disabled={isPending} onClick={() => setIsAsking(true)}>Allow</Button>
        <Button variant="outline" disabled={isPending} onClick={() => decide(false)}>Decline</Button>
      </div>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <ConfirmationDialog
        open={isAsking}
        onOpenChange={setIsAsking}
        title="Allow support access?"
        description={`${adminName} will see your clinic's settings, your staff's names and emails, and how much is stored, for ${hours} ${hours === 1 ? "hour" : "hours"}. Support cannot see patients, notes, prescriptions or invoices, and cannot change anything. You can end this at any time.`}
        confirmLabel="Allow access"
        tone="primary"
        isPending={isPending}
        onConfirm={() => decide(true)}
      />
    </div>
  );
}

/** The owner passes the clinic. An administrator gives up their own access without it. */
export function EndAccessButton({ clinicId, grantId, label = "End access now" }: { clinicId?: string; grantId: string; label?: string }): ReactElement {
  const { run, isPending, error } = useActionRunner();
  return (
    <div className="space-y-3">
      <Button variant="outline" disabled={isPending} onClick={() => run(() => (clinicId ? endAccessAction({ clinicId, grantId }) : endMyAccessAction({ grantId })))}>{isPending ? "Working…" : label}</Button>
      {error ? <Notice tone="danger">{error}</Notice> : null}
    </div>
  );
}
