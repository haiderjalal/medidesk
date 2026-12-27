"use client";

import { useRouter } from "next/navigation";
import type { ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { CheckboxField, TextField } from "@/components/ui/field";
import { saveRoleAction } from "@/features/staff/actions/staff.actions";
import { saveRoleSchema, type SaveRoleInput } from "@/features/staff/schemas/staffSchemas";
import { useActionForm } from "@/hooks/useActionForm";
import type { PermissionKey } from "@/lib/permissions/keys";

interface RoleFormProps {
  values: SaveRoleInput;
  permissions: { key: PermissionKey; description: string }[];
}

export function RoleForm({ values, permissions }: RoleFormProps): ReactElement {
  const router = useRouter();
  const { form, submit, isPending, formError } = useActionForm({
    schema: saveRoleSchema,
    defaultValues: values,
    action: saveRoleAction,
    onSuccess: () => {
      if (!values.roleId) form.reset();
      router.refresh();
    },
  });
  const { errors, isSubmitSuccessful } = form.formState;
  return (
    <form method="post" onSubmit={submit} noValidate className="space-y-4">
      {formError ? <Notice tone="danger">{formError}</Notice> : null}
      {isSubmitSuccessful && !formError ? <Notice tone="success">Role saved.</Notice> : null}
      <TextField label="Role name" className="max-w-sm" error={errors.name?.message} {...form.register("name")} />
      <fieldset>
        <legend className="font-medium">Permissions</legend>
        {errors.permissionKeys ? <p role="alert" className="mt-1 text-danger-text">{errors.permissionKeys.message}</p> : null}
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {permissions.map(({ key, description }) => (
            <CheckboxField key={key} label={description} value={key} {...form.register("permissionKeys")} />
          ))}
        </div>
      </fieldset>
      <Button type="submit" disabled={isPending}>{isPending ? "Saving…" : "Save role"}</Button>
    </form>
  );
}
