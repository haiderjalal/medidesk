"use client";

import { useState, type ReactElement } from "react";

import { CopyLink } from "@/components/shared/CopyLink";
import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/field";
import { inviteStaffAction } from "@/features/staff/actions/staff.actions";
import { inviteSchema } from "@/features/staff/schemas/staffSchemas";
import { useActionForm } from "@/hooks/useActionForm";

interface InviteStaffFormProps {
  clinicId: string;
  roles: { id: string; name: string }[];
}

export function InviteStaffForm({ clinicId, roles }: InviteStaffFormProps): ReactElement {
  const [link, setLink] = useState<string | null>(null);
  const { form, submit, isPending, formError } = useActionForm({
    schema: inviteSchema,
    defaultValues: { clinicId, email: "", roleId: "" },
    action: inviteStaffAction,
    onSuccess: (data) => {
      setLink(data.link);
      form.reset();
    },
  });
  const { errors } = form.formState;
  return (
    <div className="space-y-4">
      <form method="post" onSubmit={submit} noValidate className="grid items-start gap-4 sm:grid-cols-[1fr_14rem_auto]">
        <TextField label="Email" type="email" error={errors.email?.message} {...form.register("email")} />
        <SelectField label="Role" error={errors.roleId?.message} {...form.register("roleId")}>
          <option value="">Choose a role</option>
          {roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
        </SelectField>
        <Button type="submit" className="sm:mt-6.5" disabled={isPending}>{isPending ? "Creating…" : "Create invitation"}</Button>
      </form>
      {formError ? <Notice tone="danger">{formError}</Notice> : null}
      {link ? (
        <Notice tone="success">
          <p>Send this link to them yourself. It is shown only once, works for 7 days, and only for that email address.</p>
          <CopyLink link={link} />
        </Notice>
      ) : null}
    </div>
  );
}
