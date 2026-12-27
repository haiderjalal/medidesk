"use client";

import { useRouter } from "next/navigation";
import type { ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { resetPasswordAction } from "@/features/authentication/actions/auth.actions";
import { resetPasswordSchema } from "@/features/authentication/schemas/authSchemas";
import { useActionForm } from "@/hooks/useActionForm";

export function ResetPasswordForm(): ReactElement {
  const router = useRouter();
  const { form, submit, isPending, formError } = useActionForm({
    schema: resetPasswordSchema,
    defaultValues: { password: "", confirmation: "" },
    action: resetPasswordAction,
    onSuccess: () => router.replace("/start"),
  });
  const { errors } = form.formState;
  return (
    <form method="post" onSubmit={submit} noValidate className="space-y-4">
      {formError ? <Notice tone="danger">{formError}</Notice> : null}
      <TextField label="New password" type="password" autoComplete="new-password" hint="At least 10 characters." error={errors.password?.message} {...form.register("password")} />
      <TextField label="Repeat new password" type="password" autoComplete="new-password" error={errors.confirmation?.message} {...form.register("confirmation")} />
      <Button type="submit" className="w-full" disabled={isPending}>{isPending ? "Saving…" : "Save new password"}</Button>
    </form>
  );
}
