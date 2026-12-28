import { CalendarClock, Globe, HeartPulse } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { NoAccess } from "@/components/shared/StateMessage";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card } from "@/components/ui/card";
import { listPendingAppointments, listWaitingRequests } from "@/features/onlineBooking/repositories/bookingRequest.repository";
import { getPeopleNames } from "@/features/staff/repositories/people.repository";
import { requirePageClinic } from "@/lib/auth/guards";
import { formatDay, formatTime, getLocalParts } from "@/lib/dates/calendar";
import { formatPhone } from "@/lib/phone";

export const metadata: Metadata = { title: "Online requests" };

interface RequestRowProps {
  href: string;
  name: string;
  detail: string;
  startsAt: string;
  timezone: string;
}

function RequestRow({ href, name, detail, startsAt, timezone }: RequestRowProps): ReactElement {
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 py-3">
      <div className="min-w-0">
        <Link className="link font-semibold break-words" href={href}>{name}</Link>
        <p className="break-words text-muted">{detail}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{formatDay(getLocalParts(startsAt, timezone).day)}, {formatTime(startsAt, timezone)}</span>
        {new Date(startsAt) < new Date() ? <StatusBadge tone="danger" label="Time passed" /> : <StatusBadge tone="warning" label="Waiting" />}
      </div>
    </li>
  );
}

export default async function BookingRequestsPage(): Promise<ReactElement> {
  const clinic = await requirePageClinic();
  if (!clinic.permissions.has("appointments.read")) return <NoAccess />;
  const [requests, pending, names] = await Promise.all([listWaitingRequests(clinic.id), listPendingAppointments(clinic.id), getPeopleNames(clinic.id)]);
  const doctorName = (id: string) => names.get(id) ?? "Former doctor";
  return (
    <>
      <PageHeader icon={CalendarClock} title="Online requests" description="Each one holds its time until you confirm or decline it." />
      <Card title="From your public page" icon={Globe} accent="var(--color-electric)">
        {requests.length === 0 ? <p className="text-muted">Nothing waiting. {clinic.permissions.has("clinic.settings.manage") ? <Link className="link" href="/app/settings/public-page">Public page settings</Link> : null}</p> : (
          <ul className="divide-y divide-line">
            {requests.map((request) => <RequestRow key={request.id} href={`/app/booking-requests/${request.id}`} name={request.full_name} detail={`${formatPhone(request.phone_e164)}. ${request.services?.name ?? "Service"}, ${doctorName(request.doctor_id)}`} startsAt={request.starts_at} timezone={clinic.timezone} />)}
          </ul>
        )}
      </Card>
      <Card title="From the patient portal" icon={HeartPulse} accent="var(--color-teal)">
        {pending.length === 0 ? <p className="text-muted">Nothing waiting.</p> : (
          <ul className="divide-y divide-line">
            {pending.map((item) => <RequestRow key={item.id} href={`/app/appointments/${item.id}`} name={item.patients?.full_name ?? "Patient"} detail={`${item.services?.name ?? "Service"}, ${doctorName(item.doctor_id)}`} startsAt={item.starts_at} timezone={clinic.timezone} />)}
          </ul>
        )}
      </Card>
    </>
  );
}
