"use client";

import { useRouter } from "next/navigation";
import type { ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { acceptPortalInvitationAction } from "@/features/portal/actions/portal.actions";
import { acceptPortalSchema } from "@/features/portal/schemas/portalSchemas";
import { useActionForm } from "@/hooks/useActionForm";

interface AcceptPortalFormProps {
  token: string;
  canUseBirthDate: boolean;
  canUsePhone: boolean;
}

export function AcceptPortalForm({ token, canUseBirthDate, canUsePhone }: AcceptPortalFormProps): ReactElement {
  const router = useRouter();
  const { form, submit, isPending, formError } = useActionForm({
    schema: acceptPortalSchema,
    defaultValues: { token, dateOfBirth: "", phone: "" },
    action: acceptPortalInvitationAction,
    onSuccess: ({ accountId }) => router.replace(`/portal/${accountId}`),
  });
  const { errors } = form.formState;
  return (
    <form method="post" onSubmit={submit} noValidate className="space-y-4">
      {canUseBirthDate ? <TextField label="Patient's birth date" type="date" error={errors.dateOfBirth?.message} {...form.register("dateOfBirth")} /> : null}
      {canUseBirthDate && canUsePhone ? <p className="text-center text-muted">or</p> : null}
      {canUsePhone ? <TextField label="Phone number the clinic has" type="tel" inputMode="tel" error={errors.phone?.message ?? (canUseBirthDate ? undefined : errors.dateOfBirth?.message)} {...form.register("phone")} /> : null}
      {formError ? <Notice tone="danger">{formError}</Notice> : null}
      <Button type="submit" className="w-full" disabled={isPending}>{isPending ? "Checking…" : "Open the portal"}</Button>
      <p className="text-xs text-muted">After 5 wrong answers the link stops working, and the clinic has to send a new one.</p>
    </form>
  );
}
