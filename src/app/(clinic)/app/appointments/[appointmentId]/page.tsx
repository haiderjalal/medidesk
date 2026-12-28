import { CalendarCheck, CalendarClock, ClipboardPen, History, ListChecks, Mail, ReceiptText } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";
import { z } from "zod";

import { PageHeader } from "@/components/layout/PageHeader";
import { NoAccess } from "@/components/shared/StateMessage";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
import { RescheduleForm } from "@/features/appointments/components/RescheduleForm";
import { StatusActions } from "@/features/appointments/components/StatusActions";
import { getAppointment, type AppointmentHistoryEntry } from "@/features/appointments/repositories/appointment.repository";
import { getNextStatuses, STATUS_BADGES } from "@/features/appointments/status";
import { InvoiceList } from "@/features/billing/components/InvoiceList";
import { listInvoices } from "@/features/billing/repositories/billing.repository";
import { StartConsultationButton } from "@/features/consultations/components/StartConsultationButton";
import { listLocations } from "@/features/clinics/repositories/setup.repository";
import { NotificationList } from "@/features/notifications/components/NotificationList";
import { listNotifications } from "@/features/notifications/repositories/notification.repository";
import { getPeopleNames } from "@/features/staff/repositories/people.repository";
import { requirePageClinic, requirePageUser } from "@/lib/auth/guards";
import { formatDay, formatTime, getLocalParts } from "@/lib/dates/calendar";
import { formatDateTime, getToday } from "@/lib/dates/format";
import { formatPhone } from "@/lib/phone";

export const metadata: Metadata = { title: "Appointment" };

const MAX_INVOICES = 20;
const MAX_EMAILS = 20;

function describeChange(entry: AppointmentHistoryEntry, timezone: string): string {
  if (!entry.old_status) return `Booked for ${formatDateTime(entry.new_starts_at, timezone)}`;
  if (entry.old_starts_at && entry.old_starts_at !== entry.new_starts_at) return `Moved from ${formatDateTime(entry.old_starts_at, timezone)} to ${formatDateTime(entry.new_starts_at, timezone)}`;
  return STATUS_BADGES[entry.new_status].label;
}

export default async function AppointmentPage({ params }: { params: Promise<{ appointmentId: string }> }): Promise<ReactElement> {
  const [user, clinic] = await Promise.all([requirePageUser(), requirePageClinic()]);
  if (!clinic.permissions.has("appointments.read")) return <NoAccess />;
  const { appointmentId } = await params;
  const isId = z.uuid().safeParse(appointmentId).success;
  const canSeeInvoices = clinic.permissions.has("invoices.read") && isId;
  const [found, names, locations, invoices, emails] = await Promise.all([
    getAppointment(clinic.id, appointmentId),
    getPeopleNames(clinic.id),
    listLocations(clinic.id),
    canSeeInvoices ? listInvoices(clinic.id, { appointmentId }, { page: 1, pageSize: MAX_INVOICES }) : null,
    isId ? listNotifications(clinic.id, { page: 1, pageSize: MAX_EMAILS }, appointmentId) : null,
  ]);
  if (!found) notFound();
  const { appointment, history } = found;
  const patient = appointment.patients;
  const { day } = getLocalParts(appointment.starts_at, clinic.timezone);
  const today = getToday(clinic.timezone);
  const canUpdate = clinic.permissions.has("appointments.update");
  const next = canUpdate ? getNextStatuses({ status: appointment.status, startsAt: appointment.starts_at }, day === today) : [];
  const canConsult = clinic.isDoctor && appointment.doctor_id === user.id && clinic.permissions.has("consultations.create") && (appointment.status === "checked_in" || appointment.status === "in_progress");
  const canInvoice = clinic.permissions.has("invoices.create") && clinic.permissions.has("patients.read") && appointment.status !== "cancelled" && appointment.status !== "no_show";
  const canMove = canUpdate && (appointment.status === "pending" || appointment.status === "confirmed");
  const details: [label: string, value: string | null | undefined][] = [
    ["Doctor", names.get(appointment.doctor_id) ?? "Former doctor"],
    ["Service", appointment.services?.name],
    ["Location", locations.find(({ id }) => id === appointment.location_id)?.name],
    ["Phone", patient?.phone_e164 && formatPhone(patient.phone_e164)],
    ["Note", appointment.note],
    ["Reason for cancelling", appointment.cancelled_reason],
  ];
  return (
    <>
      <PageHeader
        icon={CalendarCheck}
        title={patient?.full_name ?? "Appointment"}
        description={`${formatDay(day, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}, ${formatTime(appointment.starts_at, clinic.timezone)} to ${formatTime(appointment.ends_at, clinic.timezone)}`}
        back={{ href: `/app/appointments?date=${day}`, label: "Appointments" }}
        action={<StatusBadge {...STATUS_BADGES[appointment.status]} />}
      />
      <div className="grid items-start gap-6 *:min-w-0 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-6">
          <Card title="Details" icon={CalendarCheck} action={patient && clinic.permissions.has("patients.read") ? <Link className="link py-1" href={`/app/patients/${patient.id}`}>Open patient</Link> : null}>
            <dl className="grid gap-4 sm:grid-cols-2">
              {details.filter(([, value]) => value).map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-xs text-muted">{label}</dt><dd className="font-medium break-words">{value}</dd></div>)}
            </dl>
          </Card>
          {canConsult && patient ? <Card title="Consultation" description="Write the note and prescription for this visit." icon={ClipboardPen} accent="var(--color-coral)" action={<StartConsultationButton clinicId={clinic.id} patientId={patient.id} appointmentId={appointment.id} />} /> : null}
          {invoices && (canInvoice || invoices.items.length > 0) ? (
            <Card title="Invoice" icon={ReceiptText} accent="var(--color-electric)" action={canInvoice ? <Button asChild variant="outline"><Link href={`/app/billing/invoices/new?appointment=${appointment.id}`}>{invoices.items.length > 0 ? "Create another" : "Create invoice"}</Link></Button> : null}>
              {invoices.items.length > 0 ? <InvoiceList invoices={invoices.items} timezone={clinic.timezone} /> : <p className="text-muted">Nothing charged for this visit yet.</p>}
            </Card>
          ) : null}
          {next.length > 0 ? <Card title="Next step" icon={ListChecks} accent="var(--color-teal)"><StatusActions clinicId={clinic.id} appointmentId={appointment.id} next={next} /></Card> : null}
          {canMove ? (
            <Card title="Move to another time" icon={CalendarClock} accent="var(--color-amber)">
              <Disclosure label="Choose a new time">
                <RescheduleForm clinicId={clinic.id} appointmentId={appointment.id} doctorId={appointment.doctor_id} serviceId={appointment.service_id} timezone={clinic.timezone} today={today} />
              </Disclosure>
            </Card>
          ) : null}
        </div>
        <div className="space-y-6">
        {emails && emails.items.length > 0 ? <Card title="Emails to the patient" icon={Mail} accent="var(--color-teal)"><NotificationList notifications={emails.items} timezone={clinic.timezone} /></Card> : null}
        <Card title="History" icon={History} accent="var(--color-lavender)">
          <ol className="divide-y divide-line">
            {history.map((entry) => (
              <li key={entry.id} className="py-3 first:pt-0">
                <p className="font-medium">{describeChange(entry, clinic.timezone)}</p>
                {entry.reason ? <p className="break-words">{entry.reason}</p> : null}
                <p className="text-xs text-muted">{names.get(entry.actor_id) ?? (entry.new_status === "pending" && !entry.old_status ? "Patient portal" : "Former member")}, {formatDateTime(entry.created_at, clinic.timezone)}</p>
              </li>
            ))}
          </ol>
        </Card>
        </div>
      </div>
    </>
  );
}
