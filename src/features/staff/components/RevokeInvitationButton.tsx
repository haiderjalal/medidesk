"use client";

import type { ReactElement } from "react";

import { Button } from "@/components/ui/button";
import { revokeInvitationAction } from "@/features/staff/actions/staff.actions";
import { useActionRunner } from "@/hooks/useActionRunner";

interface RevokeInvitationButtonProps {
  clinicId: string;
  invitationId: string;
  email: string;
}

export function RevokeInvitationButton({ clinicId, invitationId, email }: RevokeInvitationButtonProps): ReactElement {
  const { run, isPending, error } = useActionRunner();
  return (
    <div>
      <Button variant="outline" disabled={isPending} aria-label={`Revoke invitation for ${email}`} onClick={() => run(() => revokeInvitationAction({ clinicId, invitationId }))}>Revoke</Button>
      {error ? <p role="alert" className="mt-1 text-danger-text">{error}</p> : null}
    </div>
  );
}
