"use client";

import { useRouter } from "next/navigation";
import type { ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { setClinicStatusAction } from "@/features/platform-admin/actions/platform.actions";
import { clinicStatusSchema } from "@/features/platform-admin/schemas/platformSchemas";
import { useActionForm } from "@/hooks/useActionForm";

export function ClinicStatusForm({ clinicId, status }: { clinicId: string; status: "active" | "suspended" }): ReactElement {
  const router = useRouter();
  const isActive = status === "active";
  const { form, submit, isPending, formError } = useActionForm({
    schema: clinicStatusSchema,
    defaultValues: { clinicId, status: isActive ? "suspended" : "active", reason: "" },
    action: setClinicStatusAction,
    onSuccess: () => router.refresh(),
  });
  return (
    <form method="post" onSubmit={submit} noValidate className="space-y-4">
      {formError ? <Notice tone="danger">{formError}</Notice> : null}
      <TextField label="Reason" hint="Recorded in the audit log and visible to the clinic owner." error={form.formState.errors.reason?.message} {...form.register("reason")} />
      <Button type="submit" variant={isActive ? "danger" : "primary"} disabled={isPending}>{isActive ? "Suspend clinic" : "Reactivate clinic"}</Button>
    </form>
  );
}
