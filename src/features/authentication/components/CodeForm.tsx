"use client";

import { useRouter } from "next/navigation";
import type { ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/field";
import { verifyCodeAction } from "@/features/authentication/actions/twoStep.actions";
import { verifyCodeSchema } from "@/features/authentication/schemas/twoStepSchemas";
import { useActionForm } from "@/hooks/useActionForm";

interface CodeFormProps {
  authenticators: { id: string; label: string }[];
  next: string;
  submitLabel: string;
}

export function CodeForm({ authenticators, next, submitLabel }: CodeFormProps): ReactElement {
  const router = useRouter();
  const { form, submit, isPending, formError } = useActionForm({
    schema: verifyCodeSchema,
    defaultValues: { factorId: authenticators[0]?.id ?? "", code: "", next },
    action: verifyCodeAction,
    onSuccess: ({ redirectTo }) => router.replace(redirectTo),
  });
  const { errors } = form.formState;
  return (
    <form method="post" onSubmit={submit} noValidate className="space-y-4">
      {formError ? <Notice tone="danger">{formError}</Notice> : null}
      {authenticators.length > 1 ? (
        <SelectField label="Authenticator" error={errors.factorId?.message} {...form.register("factorId")}>
          {authenticators.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
        </SelectField>
      ) : null}
      <TextField label="6-digit code" inputMode="numeric" autoComplete="one-time-code" maxLength={9} error={errors.code?.message} {...form.register("code")} />
      <Button type="submit" className="w-full" disabled={isPending}>{isPending ? "Checking…" : submitLabel}</Button>
    </form>
  );
}
