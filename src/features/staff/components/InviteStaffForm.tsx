"use client";

import { useState, type ReactElement } from "react";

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
  const [isCopied, setIsCopied] = useState(false);
  const { form, submit, isPending, formError } = useActionForm({
    schema: inviteSchema,
    defaultValues: { clinicId, email: "", roleId: "" },
    action: inviteStaffAction,
    onSuccess: (data) => {
      setLink(data.link);
      setIsCopied(false);
      form.reset();
    },
  });
  const { errors } = form.formState;
  const copy = async (value: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(value);
      setIsCopied(true);
    } catch {
      // Clipboard access can be refused. The link stays visible to copy by hand.
      setIsCopied(false);
    }
  };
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
          <p className="mt-2 font-mono text-xs break-all select-all">{link}</p>
          <Button variant="outline" className="mt-3" onClick={() => copy(link)}>{isCopied ? "Copied" : "Copy link"}</Button>
        </Notice>
      ) : null}
    </div>
  );
}
