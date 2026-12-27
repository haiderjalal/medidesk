import { CalendarClock, History, MailOpen, MapPin, Stethoscope, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactElement } from "react";

import { StatCard } from "@/components/shared/StatCard";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card } from "@/components/ui/card";
import { getFullName } from "@/features/authentication/repositories/profile.repository";
import { ActivityTimeline } from "@/features/clinics/components/ActivityTimeline";
import { DashboardWelcome } from "@/features/clinics/components/DashboardWelcome";
import { SetupChecklist, type SetupStep } from "@/features/clinics/components/SetupChecklist";
import { SpecialtyChips } from "@/features/clinics/components/SpecialtyChips";
import { getClinicProfile, getSubscription, listAuditEntries } from "@/features/clinics/repositories/clinic.repository";
import { listClinicSpecialtyIds, listLocations, listSpecialties } from "@/features/clinics/repositories/setup.repository";
import { RoleBreakdown } from "@/features/staff/components/RoleBreakdown";
import { listMembers, listOpenInvitations, listRoles } from "@/features/staff/repositories/staff.repository";
import { requirePageClinic, requirePageUser } from "@/lib/auth/guards";
import { formatDate, getDaysLeft } from "@/lib/dates/format";

export const metadata: Metadata = { title: "Dashboard" };

const RECENT_ACTIVITY = 6;

export default async function DashboardPage(): Promise<ReactElement> {
  const [user, clinic] = await Promise.all([requirePageUser(), requirePageClinic()]);
  const canManageStaff = clinic.permissions.has("staff.manage");
  const canManageClinic = clinic.permissions.has("clinic.settings.manage");
  const [fullName, subscription, profile, locations, allSpecialties, specialtyIds, members, invitations, roles, activity] = await Promise.all([
    getFullName(user.id),
    getSubscription(clinic.id),
    getClinicProfile(clinic.id),
    listLocations(clinic.id),
    listSpecialties(),
    listClinicSpecialtyIds(clinic.id),
    canManageStaff ? listMembers(clinic.id) : [],
    canManageStaff ? listOpenInvitations(clinic.id) : [],
    canManageStaff ? listRoles(clinic.id) : [],
    clinic.permissions.has("audit.read") ? listAuditEntries(clinic.id, 1, RECENT_ACTIVITY) : null,
  ]);
  const specialties = allSpecialties.filter(({ id }) => specialtyIds.includes(id)).map(({ name }) => name);
  const openLocations = locations.filter(({ active }) => active).length;
  const activeMembers = members.filter(({ status }) => status === "active");
  const roleNames = new Map(roles.map(({ id, name }) => [id, name]));
  const names = new Map(members.map((member) => [member.user_id, member.profiles.full_name || member.profiles.email || "Unnamed"]));
  const setupSteps: SetupStep[] = [
    { label: "Add your phone, address and city", href: "/app/settings", isDone: Boolean(profile.phone && profile.address && profile.city) },
    { label: "Choose your specialties", href: "/app/specialties", isDone: specialties.length > 0 },
    ...(canManageStaff ? [{ label: "Invite your team", href: "/app/staff", isDone: members.length > 1 || invitations.length > 0 }] : []),
  ];

  return (
    <>
      <DashboardWelcome fullName={fullName} isDoctor={clinic.isDoctor} timezone={clinic.timezone} canInvite={canManageStaff && clinic.isWritable} canManageClinic={canManageClinic} />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:auto-cols-fr xl:grid-flow-col xl:grid-cols-none">
        {canManageStaff ? (
          <>
            <StatCard label="Active staff" value={activeMembers.length} detail="People who can sign in" icon={Users} accent="#2878C7" href="/app/staff" />
            <StatCard label="Open invitations" value={invitations.length} detail="Waiting to be accepted" icon={MailOpen} accent="#F0A33A" href="/app/staff" />
          </>
        ) : null}
        <StatCard label="Locations" value={openLocations} detail="In use" icon={MapPin} accent="#F07878" href="/app/settings/locations" />
        <StatCard label="Specialties" value={specialties.length} detail="Offered by your clinic" icon={Stethoscope} accent="#16A085" href="/app/specialties" />
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-6">
          {canManageClinic ? <SetupChecklist steps={setupSteps} /> : null}
          {activity ? (
            <Card title="Recent activity" icon={History} accent="var(--color-secondary)" action={<Link className="link py-1" href="/app/settings/audit-log">View all</Link>}>
              {activity.entries.length > 0 ? <ActivityTimeline entries={activity.entries} names={names} timezone={clinic.timezone} /> : <p className="text-muted">Changes to your clinic will appear here.</p>}
            </Card>
          ) : null}
          <Card title="Your specialties" icon={Stethoscope} accent="var(--color-teal)">
            {specialties.length > 0 ? <SpecialtyChips names={specialties} /> : <p className="text-muted">None chosen yet.</p>}
          </Card>
        </div>
        <div className="space-y-6">
          <Card title="Subscription" icon={CalendarClock} accent="var(--color-amber)">
            {subscription ? (
              <div className="space-y-3">
                <StatusBadge tone={clinic.isWritable ? "success" : "warning"} label={clinic.isWritable ? (subscription.status === "trialing" ? "Trial" : "Active") : "Read-only"} />
                <p><span className="font-heading text-3xl font-extrabold">{getDaysLeft(subscription.expires_at)}</span> <span className="text-muted">days left</span></p>
                <p className="text-muted">Ends on {formatDate(subscription.expires_at, clinic.timezone)}.</p>
              </div>
            ) : (
              <p>No current subscription.</p>
            )}
          </Card>
          {activeMembers.length > 0 ? (
            <Card title="Team by role" icon={Users} accent="var(--color-lavender)">
              <RoleBreakdown roleNames={activeMembers.map(({ role_id }) => roleNames.get(role_id) ?? "Other")} />
            </Card>
          ) : null}
        </div>
      </div>
    </>
  );
}
