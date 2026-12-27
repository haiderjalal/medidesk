"use client";

import { useState, type ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/field";
import { uploadDocumentAction } from "@/features/patients/actions/record.actions";
import { DOCUMENT_LABELS } from "@/features/patients/labels";
import { documentSchema, type DocumentInput } from "@/features/patients/schemas/patientSchemas";
import { useActionForm } from "@/hooks/useActionForm";

function toFormData(values: DocumentInput): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

export function DocumentUploadForm({ clinicId, patientId }: { clinicId: string; patientId: string }): ReactElement {
  // A file input cannot be cleared by React, so a new key replaces it.
  const [uploads, setUploads] = useState(0);
  const { form, submit, isPending, formError } = useActionForm({
    schema: documentSchema,
    defaultValues: { clinicId, patientId, title: "", category: "lab_report" },
    action: (values) => uploadDocumentAction(toFormData(values)),
    onSuccess: () => {
      form.reset();
      setUploads((count) => count + 1);
    },
  });
  const { errors } = form.formState;
  return (
    <form method="post" onSubmit={submit} noValidate className="space-y-4">
      {formError ? <Notice tone="danger">{formError}</Notice> : null}
      {uploads > 0 && !form.formState.isDirty ? <Notice tone="success">Document saved.</Notice> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Title" autoComplete="off" placeholder="Blood test, December" error={errors.title?.message} {...form.register("title")} />
        <SelectField label="Type" {...form.register("category")}>
          {Object.entries(DOCUMENT_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </SelectField>
      </div>
      <TextField
        key={uploads}
        label="File"
        type="file"
        accept="application/pdf,image/jpeg,image/png,image/webp"
        className="py-2"
        hint="PDF, JPEG, PNG or WebP, up to 4 MB."
        error={errors.file?.message}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) form.setValue("file", file, { shouldValidate: true, shouldDirty: true });
          else form.resetField("file");
        }}
      />
      <Button type="submit" disabled={isPending}>{isPending ? "Uploading…" : "Upload"}</Button>
    </form>
  );
}
