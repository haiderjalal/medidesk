"use client";

import type { ReactElement } from "react";

import { Button } from "@/components/ui/button";
import { setDocumentArchivedAction } from "@/features/patients/actions/record.actions";
import { useActionRunner } from "@/hooks/useActionRunner";

interface ArchiveDocumentButtonProps {
  title: string;
  document: { clinicId: string; patientId: string; documentId: string; archived: boolean };
}

/** Reversible with the same button, so it does not ask first. */
export function ArchiveDocumentButton({ title, document }: ArchiveDocumentButtonProps): ReactElement {
  const { run, isPending, error } = useActionRunner();
  const label = document.archived ? "Restore" : "Archive";
  return (
    <div>
      <Button variant="ghost" disabled={isPending} aria-label={`${label} ${title}`} onClick={() => run(() => setDocumentArchivedAction({ ...document, archived: !document.archived }))}>{label}</Button>
      {error ? <p role="alert" className="text-xs text-danger-text">{error}</p> : null}
    </div>
  );
}
