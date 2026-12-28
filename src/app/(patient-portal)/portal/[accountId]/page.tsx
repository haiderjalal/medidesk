import { CalendarCheck, FolderHeart, HeartPulse, Hospital, UserRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { Notice } from "@/components/shared/Notice";
import { Card } from "@/components/ui/card";
import { listMyIntakeForms } from "@/features/intake/repositories/intake.repository";
import { EmailSwitch } from "@/features/notifications/components/EmailSwitch";
import { getMyEmails } from "@/features/notifications/repositories/notification.repository";
import { PortalAppointmentList } from "@/features/portal/components/PortalAppointmentList";
import { PortalRecordList } from "@/features/portal/components/PortalRecordList";
import { requirePagePortal } from "@/features/portal/portalGuard";
import { listMyAppointments, listMyRecords } from "@/features/portal/repositories/portal.repository";
import { formatCalendarDate } from "@/lib/dates/format";
import { formatPhone } from "@/lib/phone";

export const metadata: Metadata = { title: "Patient portal" };

const LATEST = 3;

export default async function PortalHomePage({ params }: { params: Promise<{ accountId: string }> }): Promise<ReactElement> {
  const { id, clinic, patient } = await requirePagePortal((await params).accountId);
  const [appointments, records, wantsEmails, forms] = await Promise.all([listMyAppointments(id, true, { page: 1, pageSize: LATEST }), listMyRecords(id), getMyEmails(id), listMyIntakeForms(id)]);
  const openForms = forms.filter((form) => form.is_open).length;
  const details: [label: string, value: string | null][] = [
    ["Patient number", patient.patient_number],
    ["Birth date", patient.date_of_birth && `${formatCalendarDate(patient.date_of_birth)}${patient.dob_is_estimated ? " (estimate)" : ""}`],
    ["Phone", patient.phone_e164 && formatPhone(patient.phone_e164)],
    ["Email", patient.email],
    ["Address", [patient.address, patient.city].filter(Boolean).join(", ") || null],
  ];
  return (
    <>
      <PageHeader icon={HeartPulse} title={patient.full_name} description={clinic.name} />
      {openForms > 0 ? <Notice tone="warning"><Link className="link" href={`/portal/${id}/forms`}>{openForms === 1 ? "The clinic sent you a form to fill in" : `The clinic sent you ${openForms} forms to fill in`}</Link></Notice> : null}
      <div className="grid items-start gap-6 *:min-w-0 lg:grid-cols-2">
        <Card title="Next appointments" icon={CalendarCheck} accent="var(--color-electric)" action={<Link className="link py-1" href={`/portal/${id}/appointments`}>See all</Link>}>
          <PortalAppointmentList appointments={appointments.items} timezone={clinic.timezone} emptyText="No appointments coming up." />
        </Card>
        <Card title="Latest records" icon={FolderHeart} accent="var(--color-teal)" action={<Link className="link py-1" href={`/portal/${id}/records`}>See all</Link>}>
          <PortalRecordList accountId={id} records={records.slice(0, LATEST)} timezone={clinic.timezone} />
        </Card>
        <Card title="Details the clinic has" description="Tell the clinic if something is wrong." icon={UserRound}>
          <dl className="grid gap-4 sm:grid-cols-2">
            {details.map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-xs text-muted">{label}</dt><dd className={value ? "font-medium break-words" : "text-muted"}>{value ?? "Not recorded"}</dd></div>)}
          </dl>
          {patient.email ? <div className="mt-5 border-t border-line pt-5"><EmailSwitch target={{ kind: "me", accountId: id }} isOn={wantsEmails} /></div> : null}
        </Card>
        <Card title="Contact the clinic" icon={Hospital} accent="var(--color-coral)">
          <div className="space-y-1.5">
            {clinic.phone ? <p><a className="link" href={`tel:${clinic.phone.replace(/[^+\d]/g, "")}`}>{clinic.phone}</a></p> : null}
            {clinic.email ? <p><a className="link break-all" href={`mailto:${clinic.email}`}>{clinic.email}</a></p> : null}
            {clinic.address ? <p className="break-words">{clinic.address}</p> : null}
            <p className="text-muted">Do not use this portal in an emergency. Call 1122 or go to the nearest hospital.</p>
          </div>
        </Card>
      </div>
    </>
  );
}
