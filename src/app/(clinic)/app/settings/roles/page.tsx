import { Plus, ShieldCheck, UserCog } from "lucide-react";
import type { Metadata } from "next";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { NoAccess } from "@/components/shared/StateMessage";
import { Card } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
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
      <PageHeader icon={ShieldCheck} title="Roles" description="Standard roles cannot be changed. Create your own when they do not fit." />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {roles.map((role) => (
        <Card key={role.id} icon={role.isSystem ? ShieldCheck : UserCog} accent={role.isSystem ? "var(--color-secondary)" : "var(--color-lavender)"} title={role.name} description={role.isSystem ? "Standard role" : "Your own role"}>
          <Disclosure label={`${role.isSystem ? "View" : "Edit"} ${role.permissionKeys.length} permissions`}>
              {role.isSystem ? (
                <ul className="grid list-disc gap-1 ps-5 sm:grid-cols-2">{role.permissionKeys.map((key) => <li key={key}>{descriptions.get(key)}</li>)}</ul>
              ) : (
                <RoleForm permissions={permissions} values={{ clinicId: clinic.id, roleId: role.id, name: role.name, permissionKeys: role.permissionKeys }} />
              )}
          </Disclosure>
        </Card>
        ))}
      </div>
      <Card icon={Plus} accent="var(--color-teal)" title="New role"><RoleForm permissions={permissions} values={{ clinicId: clinic.id, roleId: null, name: "", permissionKeys: [] }} /></Card>
    </>
  );
}
