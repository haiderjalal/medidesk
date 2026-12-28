"use client";

import { FileSignature, Pill } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactElement, type ReactNode } from "react";

import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { Notice } from "@/components/shared/Notice";
import { SaveIndicator } from "@/components/shared/SaveIndicator";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SelectField, TextField } from "@/components/ui/field";
import { cancelConsultationAction, chooseTemplateAction, saveNoteAction, signNoteAction } from "@/features/consultations/actions/consultation.actions";
import { NoteFields } from "@/features/consultations/components/NoteFields";
import { findProblems, hasProblems, toContent, toDraft, type NoteDraft } from "@/features/consultations/note";
import type { NoteContent, NoteTemplate } from "@/features/consultations/schemas/consultationSchemas";
import { createPrescriptionAction } from "@/features/prescriptions/actions/prescription.actions";
import { useDraft } from "@/hooks/useDraft";
import type { ActionResult } from "@/types/action";

interface ConsultationEditorProps {
  clinicId: string;
  consultationId: string;
  revision: number;
  content: NoteContent;
  template: NoteTemplate;
  /** What this doctor can choose from. The one in use may have been archived since. */
  templates: { id: string; name: string }[];
  canSign: boolean;
  canPrescribe: boolean;
  hasDraftPrescription: boolean;
  /** The prescriptions so far. */
  children: ReactNode;
}

export function ConsultationEditor({ clinicId, consultationId, revision, content, template, templates, canSign, canPrescribe, hasDraftPrescription, children }: ConsultationEditorProps): ReactElement {
  const router = useRouter();
  const reference = { clinicId, consultationId };
  const { value, update, saver, state } = useDraft<NoteDraft, { revision: number }>({
    value: toDraft(content),
    revision,
    save: (draft, current) => saveNoteAction({ ...reference, revision: current, content: toContent(draft) }),
  });
  const [nextTemplate, setNextTemplate] = useState<string | null>(null);
  const [asking, setAsking] = useState<"sign" | "cancel" | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const problems = findProblems(value);

  /** Saves first, so that nothing typed a moment ago is missing. */
  const runSaved = (action: (revision: number) => Promise<ActionResult<unknown>>) => startTransition(async () => {
    setError(null);
    const saved = await saver.flush();
    if (saved === null) {
      setNextTemplate(null);
      return setAsking(null);
    }
    const result = await action(saved).catch(() => null);
    setAsking(null);
    setNextTemplate(null);
    if (!result?.success) setError(result?.message ?? "Could not reach the server. Reload the page to see whether this worked.");
  });
  const finish = (result: ActionResult<unknown>) => {
    if (result.success) saver.finish();
    return result;
  };
  // The page answers with the new questions, and starts this form again.
  const switchTemplate = (templateId: string) => runSaved(async (current) => finish(await chooseTemplateAction({ ...reference, revision: current, templateId })));
  const pickTemplate = (templateId: string) => (Object.values(value.answers).some((answer) => answer.trim()) ? setNextTemplate(templateId) : switchTemplate(templateId));
  const choices = templates.some(({ id }) => id === template.id) ? templates : [template, ...templates];
  const prescribe = () => runSaved(async () => {
    const result = await createPrescriptionAction(reference);
    if (result.success) router.push(`/app/prescriptions/${result.data.id}`);
    return result;
  });

  return (
    <div className="space-y-6">
      {choices.length > 1 ? (
        <Card>
          <SelectField label="Template" hint="Adds questions to the note. Your next visit starts with the same one." value={template.id} disabled={isPending} onChange={(event) => pickTemplate(event.target.value)}>
            {choices.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </SelectField>
        </Card>
      ) : null}
      <NoteFields value={value} onChange={update} problems={problems} template={template} />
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
        open={nextTemplate !== null}
        onOpenChange={() => setNextTemplate(null)}
        title="Change the template?"
        description={`Your answers under "${template.name}" will be removed. The rest of the note stays.`}
        confirmLabel="Change template"
        dismissLabel="Go back"
        isPending={isPending}
        onConfirm={() => { if (nextTemplate) switchTemplate(nextTemplate); }}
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
