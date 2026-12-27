import { CalendarDays, FileSignature, IdCard, Phone, Settings2, UserRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";

import { NoAccess } from "@/components/shared/StateMessage";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
import { AppointmentRow } from "@/features/appointments/components/AppointmentRow";
import { listPatientAppointments } from "@/features/appointments/repositories/appointment.repository";
import { ConsentForm } from "@/features/patients/components/ConsentForm";
import { ContactForm } from "@/features/patients/components/ContactForm";
import { IdentifierForm } from "@/features/patients/components/IdentifierForm";
import { IdentifierValue } from "@/features/patients/components/IdentifierValue";
import { PatientStatusActions } from "@/features/patients/components/PatientStatusActions";
import { RemoveItemButton } from "@/features/patients/components/RemoveItemButton";
import { CONSENT_LABELS, CONSENT_METHODS, IDENTIFIER_LABELS } from "@/features/patients/labels";
import { getPatient, listConsents, listContacts, listIdentifiers } from "@/features/patients/repositories/patient.repository";
import { getPeopleNames } from "@/features/staff/repositories/people.repository";
import { requirePageClinic } from "@/lib/auth/guards";
import { formatCalendarDate, formatDate, formatDateTime } from "@/lib/dates/format";
import { formatPhone } from "@/lib/phone";

export const metadata: Metadata = { title: "Patient" };

export default async function PatientPage({ params }: { params: Promise<{ patientId: string }> }): Promise<ReactElement> {
  const clinic = await requirePageClinic();
  if (!clinic.permissions.has("patients.read")) return <NoAccess />;
  const patient = await getPatient(clinic.id, (await params).patientId);
  if (!patient) notFound();
  const canSeeAppointments = clinic.permissions.has("appointments.read");
  const [contacts, identifiers, consents, names, appointments] = await Promise.all([
    listContacts(clinic.id, patient.id),
    listIdentifiers(clinic.id, patient.id),
    listConsents(clinic.id, patient.id),
    getPeopleNames(clinic.id),
    canSeeAppointments ? listPatientAppointments(clinic.id, patient.id) : [],
  ]);
  const canEdit = clinic.permissions.has("patients.update");
  const reference = { clinicId: clinic.id, patientId: patient.id };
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
      </Card>

      {canSeeAppointments ? (
        <Card
          title="Appointments"
          icon={CalendarDays}
          accent="var(--color-electric)"
          action={clinic.permissions.has("appointments.create") && patient.status === "active" ? <Button asChild><Link href={`/app/appointments/new?patient=${patient.id}`}>Book</Link></Button> : null}
        >
          {appointments.length === 0 ? <p className="text-muted">No appointments yet.</p> : (
            <ul className="divide-y divide-line">
              {appointments.map((appointment) => <li key={appointment.id}><AppointmentRow appointment={appointment} doctorName={names.get(appointment.doctor_id) ?? "Former doctor"} timezone={clinic.timezone} showDate /></li>)}
            </ul>
          )}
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
          {consents.length === 0 ? <p className="text-muted">Nothing recorded.</p> : (
            <ul className="divide-y divide-line">
              {consents.map((consent) => (
                <li key={consent.id} className="py-3">
                  <p className="flex flex-wrap items-center gap-2 font-medium">{CONSENT_LABELS[consent.type]}<StatusBadge tone={consent.given ? "success" : "warning"} label={consent.given ? "Given" : "Refused or withdrawn"} /></p>
                  <p className="text-xs text-muted">{CONSENT_METHODS[consent.method]}, {consent.version}. {names.get(consent.recorded_by) ?? "Former member"}, {formatDateTime(consent.created_at, clinic.timezone)}</p>
                </li>
              ))}
            </ul>
          )}
          {canEdit ? <Disclosure label="Record consent"><ConsentForm {...reference} /></Disclosure> : null}
        </div>
      </Card>

      {canEdit ? (
        <Card title="Record status" icon={Settings2} accent="var(--color-control)">
          <PatientStatusActions {...reference} status={patient.status} />
        </Card>
      ) : null}
    </div>
  );
}
