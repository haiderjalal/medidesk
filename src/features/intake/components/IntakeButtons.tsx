"use client";

import { useState, type ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { SelectField } from "@/components/ui/field";
import { reviewIntakeResponseAction, sendIntakeFormAction, setIntakeFormActiveAction, withdrawIntakeFormAction } from "@/features/intake/actions/intake.actions";
import { useActionRunner } from "@/hooks/useActionRunner";

export function FormActiveButton({ clinicId, formId, name, isActive }: { clinicId: string; formId: string; name: string; isActive: boolean }): ReactElement {
  const { run, isPending, error } = useActionRunner();
  return (
    <>
      <Button variant="ghost" disabled={isPending} onClick={() => run(() => setIntakeFormActiveAction({ clinicId, formId, active: !isActive }))}>{isActive ? "Archive" : "Use again"}<span className="sr-only"> {name}</span></Button>
      {error ? <div className="basis-full"><Notice tone="danger">{error}</Notice></div> : null}
    </>
  );
}

export function SendFormPanel({ clinicId, patientId, forms }: { clinicId: string; patientId: string; forms: { id: string; name: string }[] }): ReactElement {
  const [formId, setFormId] = useState(forms[0]?.id ?? "");
  const { run, isPending, error } = useActionRunner();
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-48 flex-1"><SelectField label="Form" value={formId} onChange={(event) => setFormId(event.target.value)}>{forms.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</SelectField></div>
        <Button disabled={isPending} onClick={() => run(() => sendIntakeFormAction({ clinicId, patientId, formId }))}>{isPending ? "Sending…" : "Send to portal"}</Button>
      </div>
      {error ? <Notice tone="danger">{error}</Notice> : null}
    </div>
  );
}

export function WithdrawFormButton({ clinicId, responseId, name }: { clinicId: string; responseId: string; name: string }): ReactElement {
  const { run, isPending, error } = useActionRunner();
  return (
    <>
      <Button variant="ghost" disabled={isPending} onClick={() => run(() => withdrawIntakeFormAction({ clinicId, responseId }))}>Withdraw<span className="sr-only"> {name}</span></Button>
      {error ? <div className="basis-full"><Notice tone="danger">{error}</Notice></div> : null}
    </>
  );
}

export function ReviewFormButton({ clinicId, responseId }: { clinicId: string; responseId: string }): ReactElement {
  const { run, isPending, error } = useActionRunner();
  return (
    <div className="space-y-3">
      <Button disabled={isPending} onClick={() => run(() => reviewIntakeResponseAction({ clinicId, responseId }))}>{isPending ? "Saving…" : "Mark as read"}</Button>
      {error ? <Notice tone="danger">{error}</Notice> : null}
    </div>
  );
}
