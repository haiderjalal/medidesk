"use client";

import { useState, type ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { PasswordField } from "@/components/ui/password-field";
import { registerAction } from "@/features/authentication/actions/auth.actions";
import { registerSchema } from "@/features/authentication/schemas/authSchemas";
import { useActionForm } from "@/hooks/useActionForm";

export function RegisterForm({ next }: { next: string }): ReactElement {
  const [isSent, setIsSent] = useState(false);
  const { form, submit, isPending, formError } = useActionForm({
    schema: registerSchema,
    defaultValues: { fullName: "", email: "", password: "", next },
    action: registerAction,
    onSuccess: () => setIsSent(true),
  });
  const { errors } = form.formState;
  if (isSent) {
    return <Notice tone="success">Check your email for a confirmation link. If you already have an account, sign in instead.</Notice>;
  }
  return (
    <form method="post" onSubmit={submit} noValidate className="space-y-4">
      {formError ? <Notice tone="danger">{formError}</Notice> : null}
      <TextField label="Full name" autoComplete="name" error={errors.fullName?.message} {...form.register("fullName")} />
      <TextField label="Email" type="email" autoComplete="email" error={errors.email?.message} {...form.register("email")} />
      <PasswordField label="Password" autoComplete="new-password" hint="At least 10 characters." error={errors.password?.message} {...form.register("password")} />
      <Button type="submit" className="w-full" disabled={isPending}>{isPending ? "Creating account…" : "Create account"}</Button>
    </form>
  );
}
