"use client";

import { FileSignature, Pill } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactElement, type ReactNode } from "react";

import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { Notice } from "@/components/shared/Notice";
import { SaveIndicator } from "@/components/shared/SaveIndicator";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TextField } from "@/components/ui/field";
import { cancelConsultationAction, saveNoteAction, signNoteAction } from "@/features/consultations/actions/consultation.actions";
import { NoteFields } from "@/features/consultations/components/NoteFields";
import { findProblems, hasProblems, toContent, toDraft, type NoteDraft } from "@/features/consultations/note";
import type { NoteContent } from "@/features/consultations/schemas/consultationSchemas";
import { createPrescriptionAction } from "@/features/prescriptions/actions/prescription.actions";
import { useDraft } from "@/hooks/useDraft";
import type { ActionResult } from "@/types/action";

interface ConsultationEditorProps {
  clinicId: string;
  consultationId: string;
  revision: number;
  content: NoteContent;
  canSign: boolean;
  canPrescribe: boolean;
  hasDraftPrescription: boolean;
  /** The prescriptions so far. */
  children: ReactNode;
}

export function ConsultationEditor({ clinicId, consultationId, revision, content, canSign, canPrescribe, hasDraftPrescription, children }: ConsultationEditorProps): ReactElement {
  const router = useRouter();
  const reference = { clinicId, consultationId };
  const { value, update, saver, state } = useDraft<NoteDraft, { revision: number }>({
    value: toDraft(content),
    revision,
    save: (draft, current) => saveNoteAction({ ...reference, revision: current, content: toContent(draft) }),
  });
  const [asking, setAsking] = useState<"sign" | "cancel" | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const problems = findProblems(value);

  /** Saves first, so that nothing typed a moment ago is missing. */
  const runSaved = (action: (revision: number) => Promise<ActionResult<unknown>>) => startTransition(async () => {
    setError(null);
    const saved = await saver.flush();
    if (saved === null) return setAsking(null);
    const result = await action(saved).catch(() => null);
    setAsking(null);
    if (!result?.success) setError(result?.message ?? "Could not reach the server. Reload the page to see whether this worked.");
  });
  const finish = (result: ActionResult<unknown>) => {
    if (result.success) saver.finish();
    return result;
  };
  const prescribe = () => runSaved(async () => {
    const result = await createPrescriptionAction(reference);
    if (result.success) router.push(`/app/prescriptions/${result.data.id}`);
    return result;
  });

  return (
    <div className="space-y-6">
      <NoteFields value={value} onChange={update} problems={problems} />
      <Card title="Prescriptions" icon={Pill} accent="var(--color-teal)" action={canPrescribe && !hasDraftPrescription ? <Button variant="outline" disabled={isPending} onClick={prescribe}>Write one</Button> : null}>{children}</Card>
      <div className="sticky bottom-0 z-10 -mx-4 space-y-3 border-t border-line bg-surface/95 px-4 py-3 backdrop-blur-md sm:mx-0 sm:rounded-t-2xl sm:border-x sm:px-6">
        {state.status === "failed" ? <Notice tone="danger">{state.message}</Notice> : null}
        {error ? <Notice tone="danger">{error}</Notice> : null}
        {hasProblems(problems) ? <Notice tone="warning">Entries marked in red are not saved yet.</Notice> : null}
        <div className="flex flex-wrap items-center gap-2">
          <div className="me-auto"><SaveIndicator state={state} /></div>
          <Button variant="ghost" disabled={isPending} onClick={() => setAsking("cancel")}>Started by mistake</Button>
          {canSign ? <Button disabled={isPending || hasProblems(problems)} onClick={() => setAsking("sign")}><FileSignature aria-hidden="true" />Sign note</Button> : null}
        </div>
      </div>
      <ConfirmationDialog
        open={asking === "sign"}
        onOpenChange={() => setAsking(null)}
        title="Sign this note?"
        description={`After signing it cannot be edited, only corrected with a reason. The visit is marked as completed.${hasDraftPrescription ? " The prescription is still a draft and must be signed separately." : ""}`}
        confirmLabel="Sign and finish"
        tone="primary"
        isPending={isPending}
        onConfirm={() => runSaved(async (current) => finish(await signNoteAction({ ...reference, revision: current })))}
      />
      <ConfirmationDialog
        open={asking === "cancel"}
        onOpenChange={() => setAsking(null)}
        title="Cancel this consultation?"
        description="Use this if it was started for the wrong patient or by accident. It stays in the record, marked as cancelled."
        confirmLabel="Cancel consultation"
        dismissLabel="Go back"
        isPending={isPending}
        onConfirm={() => runSaved(async () => finish(await cancelConsultationAction({ ...reference, reason })))}
      >
        <TextField label="Reason" autoComplete="off" maxLength={300} value={reason} onChange={(event) => setReason(event.target.value)} />
      </ConfirmationDialog>
    </div>
  );
}
