import type { Metadata } from "next";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { NoAccess } from "@/components/shared/StateMessage";
import { Card } from "@/components/ui/card";
import { RoleForm } from "@/features/staff/components/RoleForm";
import { listPermissions, listRoles } from "@/features/staff/repositories/staff.repository";
import { requirePageClinic } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Roles" };

export default async function RolesPage(): Promise<ReactElement> {
  const clinic = await requirePageClinic();
  if (!clinic.permissions.has("staff.manage")) return <NoAccess />;
  const [roles, permissions] = await Promise.all([listRoles(clinic.id), listPermissions()]);
  const descriptions = new Map(permissions.map(({ key, description }) => [key, description]));
  return (
    <>
      <PageHeader title="Roles" description="Standard roles cannot be changed. Create your own when they do not fit." />
      {roles.map((role) => (
        <Card key={role.id} title={role.name}>
          <details>
            <summary className="cursor-pointer text-primary">{role.isSystem ? "View" : "Edit"} {role.permissionKeys.length} permissions</summary>
            <div className="mt-4">
              {role.isSystem ? (
                <ul className="grid list-disc gap-1 ps-5 sm:grid-cols-2">{role.permissionKeys.map((key) => <li key={key}>{descriptions.get(key)}</li>)}</ul>
              ) : (
                <RoleForm permissions={permissions} values={{ clinicId: clinic.id, roleId: role.id, name: role.name, permissionKeys: role.permissionKeys }} />
              )}
            </div>
          </details>
        </Card>
      ))}
      <Card title="New role"><RoleForm permissions={permissions} values={{ clinicId: clinic.id, roleId: null, name: "", permissionKeys: [] }} /></Card>
    </>
  );
}
