import { CalendarDays, FileSignature, HeartPulse, IdCard, Phone, Settings2, UserRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";

import { NoAccess } from "@/components/shared/StateMessage";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
import { PatientAppointmentList } from "@/features/appointments/components/PatientAppointmentList";
import { listPatientAppointments } from "@/features/appointments/repositories/appointment.repository";
import { EmailSwitch } from "@/features/notifications/components/EmailSwitch";
import { ConsentForm } from "@/features/patients/components/ConsentForm";
import { ConsentList } from "@/features/patients/components/ConsentList";
import { ContactForm } from "@/features/patients/components/ContactForm";
import { IdentifierForm } from "@/features/patients/components/IdentifierForm";
import { IdentifierValue } from "@/features/patients/components/IdentifierValue";
import { PatientStatusActions } from "@/features/patients/components/PatientStatusActions";
import { RemoveItemButton } from "@/features/patients/components/RemoveItemButton";
import { IDENTIFIER_LABELS } from "@/features/patients/labels";
import { getPatientWith, listConsents, listContacts, listIdentifiers } from "@/features/patients/repositories/patient.repository";
import { PortalAccessPanel } from "@/features/portal/components/PortalAccessPanel";
import { getPortalAccess } from "@/features/portal/repositories/portalAccess.repository";
import { getPeopleNames } from "@/features/staff/repositories/people.repository";
import { requirePageClinic } from "@/lib/auth/guards";
import { formatCalendarDate, formatDate } from "@/lib/dates/format";
import { formatPhone } from "@/lib/phone";

export const metadata: Metadata = { title: "Patient" };

/** Each full list has its own tab. */
const LATEST = { page: 1, pageSize: 5 };

export default async function PatientPage({ params }: { params: Promise<{ patientId: string }> }): Promise<ReactElement> {
  const clinic = await requirePageClinic();
  if (!clinic.permissions.has("patients.read")) return <NoAccess />;
  const { patientId } = await params;
  const canSeeAppointments = clinic.permissions.has("appointments.read");
  const found = await getPatientWith(clinic.id, patientId, () => Promise.all([
    listContacts(clinic.id, patientId),
    listIdentifiers(clinic.id, patientId),
    listConsents(clinic.id, patientId, LATEST),
    getPeopleNames(clinic.id),
    canSeeAppointments ? listPatientAppointments(clinic.id, patientId, LATEST) : { items: [], total: 0 },
    getPortalAccess(clinic.id, patientId),
  ]));
  if (!found) notFound();
  const { patient, records: [contacts, identifiers, consents, names, appointments, portalAccess] } = found;
  const canEdit = clinic.permissions.has("patients.update");
  const reference = { clinicId: clinic.id, patientId: patient.id };
  const linkToRest = (total: number, tab: string) => (total > LATEST.pageSize ? <Link className="link mt-3 inline-block py-1" href={`/app/patients/${patient.id}/${tab}`}>See all {total}</Link> : null);
  const details: [label: string, value: string | null][] = [
    ["Phone", patient.phone_e164 && formatPhone(patient.phone_e164)],
    ["Birth date", patient.date_of_birth && `${formatCalendarDate(patient.date_of_birth)}${patient.dob_is_estimated ? " (estimate)" : ""}`],
    ["Email", patient.email],
    ["Address", [patient.address, patient.city].filter(Boolean).join(", ") || null],
    ["Registered", formatDate(patient.created_at, clinic.timezone)],
  ];
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <Card title="Details" icon={UserRound} action={canEdit ? <Button asChild variant="outline"><Link href={`/app/patients/${patient.id}/edit`}>Edit</Link></Button> : null}>
        <dl className="grid gap-4 sm:grid-cols-2">
          {details.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-xs text-muted">{label}</dt>
              <dd className={value ? "font-medium break-words" : "text-muted"}>{value ?? "Not recorded"}</dd>
            </div>
          ))}
        </dl>
        {canEdit && patient.email ? <div className="mt-5 border-t border-line pt-5"><EmailSwitch target={{ kind: "patient", ...reference }} isOn={patient.wants_emails} /></div> : null}
      </Card>

      {canSeeAppointments ? (
        <Card
          title="Appointments"
          icon={CalendarDays}
          accent="var(--color-electric)"
          action={clinic.permissions.has("appointments.create") && patient.status === "active" ? <Button asChild><Link href={`/app/appointments/new?patient=${patient.id}`}>Book</Link></Button> : null}
        >
          <PatientAppointmentList appointments={appointments.items} names={names} timezone={clinic.timezone} />
          {linkToRest(appointments.total, "appointments")}
        </Card>
      ) : null}

      <Card title="Contacts" description="Family and guardians." icon={Phone} accent="var(--color-coral)">
        <div className="space-y-3">
          {contacts.length === 0 ? <p className="text-muted">No contacts recorded.</p> : (
            <ul className="divide-y divide-line">
              {contacts.map((contact) => (
                <li key={contact.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div>
                    <p className="flex flex-wrap items-center gap-2 font-medium">
                      {contact.name}
                      {contact.is_emergency ? <StatusBadge tone="danger" label="Emergency" /> : null}
                      {contact.is_guardian ? <StatusBadge tone="neutral" label="Guardian" /> : null}
                    </p>
                    <p className="text-muted">{contact.relationship}, <a className="link" href={`tel:${contact.phone_e164}`}>{formatPhone(contact.phone_e164)}</a></p>
                  </div>
                  {canEdit ? <RemoveItemButton kind="contact" label={contact.name} item={{ ...reference, itemId: contact.id }} /> : null}
                </li>
              ))}
            </ul>
          )}
          {canEdit ? <Disclosure label="Add a contact"><ContactForm {...reference} /></Disclosure> : null}
        </div>
      </Card>

      <Card title="ID numbers" description="Showing a full number is recorded." icon={IdCard} accent="var(--color-amber)">
        <div className="space-y-3">
          {identifiers.length === 0 ? <p className="text-muted">None recorded.</p> : (
            <ul className="divide-y divide-line">
              {identifiers.map((identifier) => (
                <li key={identifier.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <IdentifierValue label={IDENTIFIER_LABELS[identifier.type]} lastFour={identifier.last_four} item={{ ...reference, itemId: identifier.id }} />
                  {canEdit ? <RemoveItemButton kind="identifier" label={IDENTIFIER_LABELS[identifier.type]} item={{ ...reference, itemId: identifier.id }} /> : null}
                </li>
              ))}
            </ul>
          )}
          {canEdit ? <Disclosure label="Add an ID number"><IdentifierForm {...reference} /></Disclosure> : null}
        </div>
      </Card>

      <Card title="Consent" description="Entries cannot be edited. Record a new one if something changes." icon={FileSignature} accent="var(--color-lavender)">
        <div className="space-y-3">
          <ConsentList consents={consents.items} names={names} timezone={clinic.timezone} />
          {linkToRest(consents.total, "consent")}
          {canEdit ? <Disclosure label="Record consent"><ConsentForm {...reference} /></Disclosure> : null}
        </div>
      </Card>

      <Card title="Patient portal" description="Patients see their appointments, and only the records you share." icon={HeartPulse} accent="var(--color-teal)">
        <PortalAccessPanel {...reference} timezone={clinic.timezone} access={portalAccess} canInvite={canEdit && patient.status === "active"} canRemove={canEdit || !clinic.isWritable} />
      </Card>

      {canEdit ? (
        <Card title="Record status" icon={Settings2} accent="var(--color-control)">
          <PatientStatusActions {...reference} status={patient.status} />
        </Card>
      ) : null}
    </div>
  );
}
