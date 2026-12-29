"use client";

import { useState, useTransition, type ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { TextAreaField } from "@/components/ui/field";
import { amendNoteAction } from "@/features/consultations/actions/consultation.actions";
import { NoteFields } from "@/features/consultations/components/NoteFields";
import { findProblems, hasProblems, toContent, toDraft } from "@/features/consultations/note";
import type { NoteContent, NoteTemplate } from "@/features/consultations/schemas/consultationSchemas";

interface AmendNoteFormProps {
  clinicId: string;
  consultationId: string;
  /** The version being corrected. */
  version: number;
  content: NoteContent;
  template: NoteTemplate;
}

export function AmendNoteForm({ clinicId, consultationId, version, content, template }: AmendNoteFormProps): ReactElement {
  const [isOpen, setIsOpen] = useState(false);
  const [draft, setDraft] = useState(() => toDraft(content));
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [reasonError, setReasonError] = useState<string>();
  const [isPending, startTransition] = useTransition();
  const problems = findProblems(draft);
  const submit = () => startTransition(async () => {
    const result = await amendNoteAction({ clinicId, consultationId, version, reason, content: toContent(draft) }).catch(() => null);
    if (result?.success) return;
    setError(result?.message ?? "Could not reach the server. Reload the page to see whether this worked.");
    setReasonError(result?.fieldErrors?.reason?.[0] ?? (result?.code === "REASON_REQUIRED" ? result.message : undefined));
  });
  if (!isOpen) return <Button variant="outline" onClick={() => setIsOpen(true)}>Correct this note</Button>;
  return (
    <div className="space-y-6">
      <Notice tone="warning">This adds a new version. The version you signed stays in the record. A correction is not saved until you sign it.</Notice>
      <NoteFields value={draft} onChange={setDraft} problems={problems} template={template} />
      <TextAreaField label="Reason for the correction" maxLength={500} value={reason} error={reasonError} onChange={(event) => setReason(event.target.value)} />
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <div className="flex flex-wrap gap-2">
        <Button disabled={isPending || hasProblems(problems)} onClick={submit}>{isPending ? "Signing…" : "Sign correction"}</Button>
        <Button variant="ghost" disabled={isPending} onClick={() => { setDraft(toDraft(content)); setError(null); setIsOpen(false); }}>Discard</Button>
      </div>
    </div>
  );
}
