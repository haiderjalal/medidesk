"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState, type ReactElement } from "react";

import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { shareRecordAction } from "@/features/portal/actions/portal.actions";
import type { RecordKind } from "@/features/portal/schemas/portalSchemas";
import { useActionRunner } from "@/hooks/useActionRunner";

const DESCRIPTIONS: Record<RecordKind, string> = {
  consultation: "The patient, and anyone else with access to their portal, can read the whole signed note, including diagnoses and later corrections.",
  prescription: "The patient, and anyone else with access to their portal, can read and print this prescription.",
  document: "The patient, and anyone else with access to their portal, can open this file.",
};

interface ShareButtonProps {
  clinicId: string;
  kind: RecordKind;
  recordId: string;
  /** What screen readers hear, so that buttons in a list can be told apart. */
  name: string;
  isShared: boolean;
  /** False while the clinic is read-only. Sharing can still be stopped. */
  canShare: boolean;
}

export function ShareButton({ clinicId, kind, recordId, name, isShared, canShare }: ShareButtonProps): ReactElement | null {
  const [isAsking, setIsAsking] = useState(false);
  const { run, isPending, error } = useActionRunner();
  const set = (shared: boolean) => run(async () => {
    const result = await shareRecordAction({ clinicId, kind, recordId, shared });
    setIsAsking(false);
    return result;
  });
  if (!isShared && !canShare) return null;
  return (
    <>
      {isShared
        ? <Button variant="outline" disabled={isPending} onClick={() => set(false)}><EyeOff aria-hidden="true" />Stop sharing<span className="sr-only"> {name} with the patient</span></Button>
        : <Button variant="outline" disabled={isPending} onClick={() => setIsAsking(true)}><Eye aria-hidden="true" />Share with patient<span className="sr-only">: {name}</span></Button>}
      {error ? <div className="basis-full"><Notice tone="danger">{error}</Notice></div> : null}
      <ConfirmationDialog open={isAsking} onOpenChange={setIsAsking} title="Share with the patient?" description={DESCRIPTIONS[kind]} confirmLabel="Share" dismissLabel="Go back" isPending={isPending} onConfirm={() => set(true)} />
    </>
  );
}
