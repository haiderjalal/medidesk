import { MailOpen, UserPlus, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactElement } from "react";

import { Avatar } from "@/components/shared/Avatar";
import { PageHeader } from "@/components/layout/PageHeader";
import { NoAccess } from "@/components/shared/StateMessage";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card } from "@/components/ui/card";
import { InviteStaffForm } from "@/features/staff/components/InviteStaffForm";
import { RevokeInvitationButton } from "@/features/staff/components/RevokeInvitationButton";
import { listMembers, listOpenInvitations, listRoles } from "@/features/staff/repositories/staff.repository";
import { requirePageClinic } from "@/lib/auth/guards";
import { formatDate } from "@/lib/dates/format";

export const metadata: Metadata = { title: "Staff" };

export default async function StaffPage(): Promise<ReactElement> {
  const clinic = await requirePageClinic();
  if (!clinic.permissions.has("staff.manage")) return <NoAccess />;
  const [members, invitations, roles] = await Promise.all([listMembers(clinic.id), listOpenInvitations(clinic.id), listRoles(clinic.id)]);
  const roleNames = new Map(roles.map((role) => [role.id, role.name]));
  return (
    <>
      <PageHeader icon={Users} title="Staff" description="Who works here, and what each person can do." />
      {clinic.isWritable ? (
        <Card id="invite" icon={UserPlus} accent="var(--color-teal)" title="Invite someone">
          <InviteStaffForm clinicId={clinic.id} roles={roles.map(({ id, name }) => ({ id, name }))} />
        </Card>
      ) : null}
      <Card icon={Users} title="Members">
        <div className="overflow-x-auto">
          <table className="w-full text-start">
            <thead className="border-b border-line text-xs text-muted">
              <tr>{["Name", "Email", "Role", "Status"].map((heading) => <th key={heading} scope="col" className="py-2 pe-4 text-start font-medium">{heading}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-line">
              {members.map((member) => (
                <tr key={member.id} className="transition-colors hover:bg-secondary/5">
                  <td className="py-3 pe-4"><Link className="flex items-center gap-3 rounded-lg font-semibold whitespace-nowrap text-primary hover:underline" href={`/app/staff/${member.id}`}><Avatar name={member.profiles.full_name || "Unnamed"} />{member.profiles.full_name || "Unnamed"}</Link></td>
                  <td className="py-3 pe-4">{member.profiles.email}</td>
                  <td className="py-3 pe-4">{roleNames.get(member.role_id)}</td>
                  <td className="py-3"><StatusBadge tone={member.status === "active" ? "success" : "warning"} label={member.status === "active" ? "Active" : "Suspended"} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Card icon={MailOpen} accent="var(--color-amber)" title="Open invitations">
        {invitations.length === 0 ? <p className="text-muted">No invitations are waiting.</p> : (
          <ul className="divide-y divide-line">
            {invitations.map((invitation) => (
              <li key={invitation.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-medium">{invitation.email}</p>
                  <p className="text-xs text-muted">{invitation.roles.name}, expires {formatDate(invitation.expires_at, clinic.timezone)}</p>
                </div>
                <RevokeInvitationButton clinicId={clinic.id} invitationId={invitation.id} email={invitation.email} />
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
