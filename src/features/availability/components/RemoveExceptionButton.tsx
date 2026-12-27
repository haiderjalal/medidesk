"use client";

import type { ReactElement } from "react";

import { Button } from "@/components/ui/button";
import { removeExceptionAction } from "@/features/availability/actions/availability.actions";
import { useActionRunner } from "@/hooks/useActionRunner";

export function RemoveExceptionButton({ clinicId, exceptionId, label }: { clinicId: string; exceptionId: string; label: string }): ReactElement {
  const { run, isPending, error } = useActionRunner();
  return (
    <div>
      <Button variant="ghost" disabled={isPending} aria-label={`Remove ${label}`} onClick={() => run(() => removeExceptionAction({ clinicId, exceptionId }))}>Remove</Button>
      {error ? <p role="alert" className="text-xs text-danger-text">{error}</p> : null}
    </div>
  );
}
