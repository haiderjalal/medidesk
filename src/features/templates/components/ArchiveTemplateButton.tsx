"use client";

import type { ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { archiveTemplateAction } from "@/features/templates/actions/template.actions";
import { useActionRunner } from "@/hooks/useActionRunner";

export function ArchiveTemplateButton({ clinicId, templateKey, name, isArchived }: { clinicId: string; templateKey: string; name: string; isArchived: boolean }): ReactElement {
  const { run, isPending, error } = useActionRunner();
  return (
    <>
      <Button variant="ghost" disabled={isPending} onClick={() => run(() => archiveTemplateAction({ clinicId, templateKey, archived: !isArchived }))}>{isArchived ? "Use again" : "Archive"}<span className="sr-only"> {name}</span></Button>
      {error ? <div className="basis-full"><Notice tone="danger">{error}</Notice></div> : null}
    </>
  );
}
