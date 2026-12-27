"use client";

import { useRouter } from "next/navigation";
import type { ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { extendSubscriptionAction } from "@/features/platform-admin/actions/platform.actions";
import { extendSubscriptionSchema } from "@/features/platform-admin/schemas/platformSchemas";
import { useActionForm } from "@/hooks/useActionForm";

export function ExtendSubscriptionForm({ clinicId }: { clinicId: string }): ReactElement {
  const router = useRouter();
  const { form, submit, isPending, formError } = useActionForm({
    schema: extendSubscriptionSchema,
    defaultValues: { clinicId, expiresOn: "", reason: "" },
    action: extendSubscriptionAction,
    onSuccess: () => {
      form.reset();
      router.refresh();
    },
  });
  const { errors } = form.formState;
  return (
    <form method="post" onSubmit={submit} noValidate className="space-y-4">
      {formError ? <Notice tone="danger">{formError}</Notice> : null}
      <TextField label="New end date" type="date" error={errors.expiresOn?.message} {...form.register("expiresOn")} />
      <TextField label="Reason" error={errors.reason?.message} {...form.register("reason")} />
      <Button type="submit" disabled={isPending}>{isPending ? "Saving…" : "Change end date"}</Button>
    </form>
  );
}
