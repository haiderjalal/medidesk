"use client";

import type { ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { setMemberPermissionAction } from "@/features/staff/actions/staff.actions";
import { useActionRunner } from "@/hooks/useActionRunner";
import type { PermissionKey } from "@/lib/permissions/keys";

interface PermissionOverridesProps {
  clinicId: string;
  memberId: string;
  permissions: { key: PermissionKey; description: string; isInRole: boolean; effect: "grant" | "deny" | null }[];
}

export function PermissionOverrides({ clinicId, memberId, permissions }: PermissionOverridesProps): ReactElement {
  const { run, isPending, error } = useActionRunner();
  return (
    <div className="space-y-3">
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <ul className="divide-y divide-line">
        {permissions.map(({ key, description, isInRole, effect }) => (
          <li key={key} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <label htmlFor={`permission-${key}`}>{description}</label>
            <select
              id={`permission-${key}`}
              className="min-h-10 w-44 rounded-lg border border-control bg-surface px-3"
              disabled={isPending}
              value={effect ?? "role"}
              onChange={(event) => {
                const value = event.target.value === "role" ? null : event.target.value;
                run(() => setMemberPermissionAction({ clinicId, memberId, key, effect: value }));
              }}
            >
              <option value="role">{isInRole ? "From role: allowed" : "From role: no"}</option>
              <option value="grant">Always allow</option>
              <option value="deny">Never allow</option>
            </select>
          </li>
        ))}
      </ul>
    </div>
  );
}
