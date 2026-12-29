"use client";

import { Download, FileSpreadsheet, ShieldAlert } from "lucide-react";
import { useState, type ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PasswordField } from "@/components/ui/password-field";
import { startExportAction } from "@/features/dataExport/actions/export.actions";
import { EXPORT_FILES, EXPORT_KINDS } from "@/features/dataExport/exportFiles";
import { startExportSchema } from "@/features/dataExport/schemas";
import { useActionForm } from "@/hooks/useActionForm";

export function ExportPanel({ clinicId }: { clinicId: string }): ReactElement {
  const [exportId, setExportId] = useState<string | null>(null);
  const { form, submit, isPending, formError } = useActionForm({
    schema: startExportSchema,
    defaultValues: { clinicId, password: "" },
    action: startExportAction,
    onSuccess: (data) => {
      form.reset();
      setExportId(data.exportId);
    },
  });
  return (
    <div className="grid items-start gap-6 *:min-w-0 lg:grid-cols-2">
      <Card title="Before you export" icon={ShieldAlert} accent="var(--color-amber)">
        <ul className="list-disc space-y-2 ps-5">
          <li>The files hold every patient&apos;s medical record and are not protected by a password. Keep them somewhere safe, and delete copies you no longer need.</li>
          <li>Unsigned notes, unsigned prescriptions and draft invoices are left out.</li>
          <li>Uploaded documents are only listed. Open a patient&apos;s record to download the documents themselves.</li>
          <li>Each export and each file you download is written to the audit log.</li>
        </ul>
      </Card>
      {exportId ? (
        <Card title="Your files" icon={FileSpreadsheet} accent="var(--color-teal)" description="Ready for ten minutes. They open in Excel.">
          <ul className="divide-y divide-line">
            {EXPORT_KINDS.map((kind) => (
              <li key={kind}>
                {/* A plain link: the answer is a file, not a page. */}
                <a className="link flex min-h-11 items-center gap-2 py-2" href={`/app/settings/export/${exportId}/${kind}`} download>
                  <Download aria-hidden="true" className="size-4 shrink-0" />{EXPORT_FILES[kind].label}
                </a>
              </li>
            ))}
          </ul>
          <Button type="button" variant="outline" className="mt-4" onClick={() => setExportId(null)}>Start again</Button>
        </Card>
      ) : (
        <Card title="Confirm it is you" icon={FileSpreadsheet} accent="var(--color-electric)">
          <form method="post" onSubmit={submit} noValidate className="space-y-4">
            {formError ? <Notice tone="danger">{formError}</Notice> : null}
            <PasswordField label="Your password" autoComplete="current-password" error={form.formState.errors.password?.message} {...form.register("password")} />
            <Button type="submit" disabled={isPending}>{isPending ? "Preparing…" : "Prepare the files"}</Button>
          </form>
        </Card>
      )}
    </div>
  );
}
