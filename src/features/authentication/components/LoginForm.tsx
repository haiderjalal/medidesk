"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { PasswordField } from "@/components/ui/password-field";
import { loginAction } from "@/features/authentication/actions/auth.actions";
import { loginSchema } from "@/features/authentication/schemas/authSchemas";
import { useActionForm } from "@/hooks/useActionForm";

export function LoginForm({ next }: { next: string }): ReactElement {
  const router = useRouter();
  const { form, submit, isPending, formError } = useActionForm({
    schema: loginSchema,
    defaultValues: { email: "", password: "", next },
    action: loginAction,
    onSuccess: ({ redirectTo }) => router.replace(redirectTo),
  });
  const { errors } = form.formState;
  return (
    <form method="post" onSubmit={submit} noValidate className="space-y-4">
      {formError ? <Notice tone="danger">{formError}</Notice> : null}
      <TextField label="Email" type="email" autoComplete="email" error={errors.email?.message} {...form.register("email")} />
      <PasswordField label="Password" autoComplete="current-password" error={errors.password?.message} {...form.register("password")} />
      <Button type="submit" className="w-full" disabled={isPending}>{isPending ? "Signing in…" : "Sign in"}</Button>
      <p className="text-center"><Link className="link" href="/forgot-password">Forgot your password?</Link></p>
    </form>
  );
}
