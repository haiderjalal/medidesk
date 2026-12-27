"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactElement } from "react";

import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { SelectField } from "@/components/ui/field";
import { updateMemberAction } from "@/features/staff/actions/staff.actions";
import type { MemberStatus } from "@/features/staff/schemas/staffSchemas";
import { useActionRunner } from "@/hooks/useActionRunner";

interface MemberAccessFormProps {
  clinicId: string;
  memberId: string;
  roleId: string;
  status: MemberStatus;
  roles: { id: string; name: string }[];
}

export function MemberAccessForm({ clinicId, memberId, roleId, status, roles }: MemberAccessFormProps): ReactElement {
  const router = useRouter();
  const [selectedRole, setSelectedRole] = useState(roleId);
  const [isConfirming, setIsConfirming] = useState(false);
  const { run, isPending, error } = useActionRunner();
  const save = (nextStatus: MemberStatus, nextRole: string, onSuccess?: () => void): void =>
    run(() => updateMemberAction({ clinicId, memberId, roleId: nextRole, status: nextStatus }), onSuccess);
  return (
    <div className="space-y-4">
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-56">
          <SelectField label="Role" value={selectedRole} onChange={(event) => setSelectedRole(event.target.value)}>
            {roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
          </SelectField>
        </div>
        <Button disabled={isPending || selectedRole === roleId} onClick={() => save(status, selectedRole)}>Save role</Button>
      </div>
      <div className="flex flex-wrap gap-2">
        {status === "active" ? (
          <Button variant="outline" disabled={isPending} onClick={() => save("suspended", roleId)}>Suspend access</Button>
        ) : (
          <Button variant="outline" disabled={isPending} onClick={() => save("active", roleId)}>Restore access</Button>
        )}
        <Button variant="outline" disabled={isPending} onClick={() => setIsConfirming(true)}>Remove from clinic</Button>
      </div>
      <ConfirmationDialog
        open={isConfirming}
        onOpenChange={setIsConfirming}
        title="Remove this person?"
        description="They lose access immediately. Records they created stay in the clinic, and you can invite them again later."
        confirmLabel="Remove"
        isPending={isPending}
        onConfirm={() => save("removed", roleId, () => router.push("/app/staff"))}
      />
    </div>
  );
}
