"use client";

import { useRouter } from "next/navigation";
import type { ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { acceptInvitationAction } from "@/features/staff/actions/staff.actions";
import { useActionRunner } from "@/hooks/useActionRunner";

export function AcceptInvitationButton({ token }: { token: string }): ReactElement {
  const router = useRouter();
  const { run, isPending, error } = useActionRunner();
  return (
    <div className="space-y-3">
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Button className="w-full" disabled={isPending} onClick={() => run(() => acceptInvitationAction({ token }), () => router.replace("/app/dashboard"))}>
        {isPending ? "Joining…" : "Join clinic"}
      </Button>
    </div>
  );
}
