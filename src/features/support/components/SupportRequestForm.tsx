"use client";

import { useState, type ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { SelectField, TextAreaField, TextField } from "@/components/ui/field";
import { createRequestAction } from "@/features/support/actions/support.actions";
import { CATEGORY_LABELS } from "@/features/support/labels";
import { createRequestSchema } from "@/features/support/schemas/supportSchemas";
import { useActionForm } from "@/hooks/useActionForm";

export function SupportRequestForm({ clinicId }: { clinicId: string }): ReactElement {
  const [isSent, setIsSent] = useState(false);
  const newValues = () => ({ clinicId, requestId: crypto.randomUUID(), category: "question" as const, subject: "", body: "" });
  const { form, submit, isPending, formError } = useActionForm({
    schema: createRequestSchema,
    defaultValues: newValues(),
    action: createRequestAction,
    onSuccess: () => {
      form.reset(newValues());
      setIsSent(true);
    },
  });
  const { errors } = form.formState;
  return (
    <form method="post" onSubmit={submit} onChange={() => setIsSent(false)} noValidate className="space-y-4">
      {formError ? <Notice tone="danger">{formError}</Notice> : null}
      {isSent && !formError ? <Notice tone="success">Sent. The answer will appear on this page.</Notice> : null}
      <SelectField label="About" {...form.register("category")}>{Object.entries(CATEGORY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</SelectField>
      <TextField label="Subject" autoComplete="off" maxLength={150} error={errors.subject?.message} {...form.register("subject")} />
      <TextAreaField label="Message" hint="Do not write patient names, phone numbers or anything medical here." maxLength={4000} error={errors.body?.message} {...form.register("body")} />
      <Button type="submit" disabled={isPending}>{isPending ? "Sending…" : "Send to support"}</Button>
    </form>
  );
}
