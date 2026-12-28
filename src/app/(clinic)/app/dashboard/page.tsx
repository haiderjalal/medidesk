import { Armchair, Banknote, CalendarClock, CalendarDays, History, MailOpen, MapPin, ReceiptText, Stethoscope, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { StatCard } from "@/components/shared/StatCard";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card } from "@/components/ui/card";
import { AppointmentRow } from "@/features/appointments/components/AppointmentRow";
import { listAppointments, listQueue } from "@/features/appointments/repositories/appointment.repository";
import { getFullName } from "@/features/authentication/repositories/profile.repository";
import { getCollectionReport } from "@/features/billing/repositories/billing.repository";
import { ActivityTimeline } from "@/features/clinics/components/ActivityTimeline";
import { DashboardWelcome } from "@/features/clinics/components/DashboardWelcome";
import { SetupChecklist, type SetupStep } from "@/features/clinics/components/SetupChecklist";
import { SpecialtyChips } from "@/features/clinics/components/SpecialtyChips";
import { getClinicProfile, getSubscription, listAuditEntries } from "@/features/clinics/repositories/clinic.repository";
import { listClinicSpecialtyIds, listLocations, listSpecialties } from "@/features/clinics/repositories/setup.repository";
import { listPendingAppointments, listWaitingRequests } from "@/features/onlineBooking/repositories/bookingRequest.repository";
import { RoleBreakdown } from "@/features/staff/components/RoleBreakdown";
import { listMembers, listOpenInvitations, listRoles } from "@/features/staff/repositories/staff.repository";
import { listServices } from "@/features/services/repositories/service.repository";
import { getPeopleNames } from "@/features/staff/repositories/people.repository";
import { listSupportAccess } from "@/features/support/repositories/support.repository";
import { isClinicContact, requirePageClinic, requirePageUser } from "@/lib/auth/guards";
import { addDays, startOfDay } from "@/lib/dates/calendar";
import { formatDate, getDaysLeft, getToday } from "@/lib/dates/format";
import { formatMoney } from "@/lib/money";

export const metadata: Metadata = { title: "Dashboard" };

const RECENT_ACTIVITY = 6;
const NEXT_APPOINTMENTS = 6;

export default async function DashboardPage(): Promise<ReactElement> {
  const [user, clinic] = await Promise.all([requirePageUser(), requirePageClinic()]);
  const canManageStaff = clinic.permissions.has("staff.manage");
  const canManageClinic = clinic.permissions.has("clinic.settings.manage");
  const canSeeAppointments = clinic.permissions.has("appointments.read");
  const today = getToday(clinic.timezone);
  const [fullName, subscription, profile, locations, allSpecialties, specialtyIds, members, invitations, roles, activity, todaysAppointments, queue, peopleNames, services, money, onlineRequests, supportAccess] = await Promise.all([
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
    canSeeAppointments ? listAppointments(clinic.id, { from: startOfDay(today, clinic.timezone), to: startOfDay(addDays(today, 1), clinic.timezone) }) : [],
    canSeeAppointments ? listQueue(clinic.id, today) : [],
    getPeopleNames(clinic.id),
    listServices(clinic.id),
    clinic.permissions.has("reports.read") ? getCollectionReport(clinic.id, today, today) : null,
    canSeeAppointments ? Promise.all([listWaitingRequests(clinic.id), listPendingAppointments(clinic.id)]).then(([requests, pending]) => requests.length + pending.length) : 0,
    clinic.roleKey === "clinic_owner" ? listSupportAccess(clinic.id) : [],
  ]);
  const specialties = allSpecialties.filter(({ id }) => specialtyIds.includes(id)).map(({ name }) => name);
  const openLocations = locations.filter(({ active }) => active).length;
  const activeMembers = members.filter(({ status }) => status === "active");
  const roleNames = new Map(roles.map(({ id, name }) => [id, name]));
  const names = new Map(members.map((member) => [member.user_id, member.profiles.full_name || member.profiles.email || "Unnamed"]));
  const booked = todaysAppointments.filter(({ status }) => status !== "cancelled" && status !== "no_show");
  const upcoming = booked.filter(({ status }) => status !== "completed").slice(0, NEXT_APPOINTMENTS);
  const waiting = queue.filter(({ status }) => status === "waiting" || status === "called").length;
  const setupSteps: SetupStep[] = [
    { label: "Add your phone, address and city", href: "/app/settings", isDone: Boolean(profile.phone && profile.address && profile.city) },
    { label: "Choose your specialties", href: "/app/specialties", isDone: specialties.length > 0 },
    ...(canManageStaff ? [{ label: "Invite your team", href: "/app/staff", isDone: members.length > 1 || invitations.length > 0 }] : []),
    { label: "Add a service patients can book", href: "/app/services", isDone: services.some(({ active, doctorIds }) => active && doctorIds.length > 0) },
  ];

  return (
    <>
      <DashboardWelcome fullName={fullName} isDoctor={clinic.isDoctor} timezone={clinic.timezone} canInvite={canManageStaff && clinic.isWritable} canManageClinic={canManageClinic} />
      {onlineRequests > 0 ? <Notice tone="warning"><Link className="link" href="/app/booking-requests">{onlineRequests === 1 ? "1 online request is" : `${onlineRequests} online requests are`} waiting for your answer</Link></Notice> : null}
      {supportAccess.some(({ state }) => state === "requested") ? <Notice tone="warning"><Link className="link" href="/app/settings/support">MediDesk support is asking for access and waiting for your answer</Link></Notice> : null}
      {supportAccess.some(({ state }) => state === "approved") ? <Notice tone="warning"><Link className="link" href="/app/settings/support">MediDesk support can see your settings and staff list now</Link></Notice> : null}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {canSeeAppointments ? (
          <>
            <StatCard label="Today" value={booked.length} detail={booked.length === 1 ? "Appointment" : "Appointments"} icon={CalendarDays} accent="#4F9CF9" href="/app/appointments" />
            <StatCard label="Waiting now" value={waiting} detail="In the waiting room" icon={Armchair} accent="#9277E8" href="/app/waiting-room" />
          </>
        ) : null}
        {money ? (
          <>
            <StatCard label="Received today" value={formatMoney(money.received_minor - money.refunded_minor)} detail="After refunds" icon={Banknote} accent="#16A085" href="/app/reports" />
            <StatCard label="Still owed" value={formatMoney(money.outstanding_minor)} detail="By all patients" icon={ReceiptText} accent="#F0A33A" href="/app/billing/invoices?show=unpaid" />
          </>
        ) : null}
        {canManageStaff ? (
          <>
            <StatCard label="Active staff" value={activeMembers.length} detail="People who can sign in" icon={Users} accent="#2878C7" href="/app/staff" />
            <StatCard label="Open invitations" value={invitations.length} detail="Waiting to be accepted" icon={MailOpen} accent="#F0A33A" href="/app/staff" />
          </>
        ) : null}
        <StatCard label="Locations" value={openLocations} detail="In use" icon={MapPin} accent="#F07878" href="/app/settings/locations" />
        <StatCard label="Specialties" value={specialties.length} detail="Offered by your clinic" icon={Stethoscope} accent="#16A085" href="/app/specialties" />
      </div>
      <div className="grid items-start gap-6 *:min-w-0 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-6">
          {canSeeAppointments ? (
            <Card title="Open today" icon={CalendarDays} accent="var(--color-electric)" action={<Link className="link py-1" href="/app/appointments">View all</Link>}>
              {upcoming.length === 0 ? <p className="text-muted">No open appointments today.</p> : (
                <ul className="divide-y divide-line">
                  {upcoming.map((appointment) => <li key={appointment.id}><AppointmentRow appointment={appointment} doctorName={peopleNames.get(appointment.doctor_id) ?? "Former doctor"} timezone={clinic.timezone} /></li>)}
                </ul>
              )}
            </Card>
          ) : null}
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
          <Card title="Subscription" icon={CalendarClock} accent="var(--color-amber)" action={isClinicContact(clinic) ? <Link className="link py-1" href="/app/settings/subscription">Details</Link> : null}>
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
