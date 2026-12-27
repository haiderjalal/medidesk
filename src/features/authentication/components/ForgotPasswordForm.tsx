"use client";

import { useState, type ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { forgotPasswordAction } from "@/features/authentication/actions/auth.actions";
import { forgotPasswordSchema } from "@/features/authentication/schemas/authSchemas";
import { useActionForm } from "@/hooks/useActionForm";

export function ForgotPasswordForm(): ReactElement {
  const [isSent, setIsSent] = useState(false);
  const { form, submit, isPending, formError } = useActionForm({
    schema: forgotPasswordSchema,
    defaultValues: { email: "" },
    action: forgotPasswordAction,
    onSuccess: () => setIsSent(true),
  });
  if (isSent) return <Notice tone="success">If that address has an account, a reset link is on its way.</Notice>;
  return (
    <form method="post" onSubmit={submit} noValidate className="space-y-4">
      {formError ? <Notice tone="danger">{formError}</Notice> : null}
      <TextField label="Email" type="email" autoComplete="email" error={form.formState.errors.email?.message} {...form.register("email")} />
      <Button type="submit" className="w-full" disabled={isPending}>{isPending ? "Sending…" : "Send reset link"}</Button>
    </form>
  );
}
