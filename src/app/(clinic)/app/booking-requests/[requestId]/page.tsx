import { CalendarClock } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { Notice } from "@/components/shared/Notice";
import { NoAccess } from "@/components/shared/StateMessage";
import { Card } from "@/components/ui/card";
import { BookingRequestDecision } from "@/features/onlineBooking/components/BookingRequestDecision";
import { getBookingRequest } from "@/features/onlineBooking/repositories/bookingRequest.repository";
import { findDuplicates, getPatient } from "@/features/patients/repositories/patient.repository";
import { getPeopleNames } from "@/features/staff/repositories/people.repository";
import { requirePageClinic } from "@/lib/auth/guards";
import { formatDay, formatTime, getLocalParts } from "@/lib/dates/calendar";
import { formatDateTime } from "@/lib/dates/format";
import { formatPhone } from "@/lib/phone";
import { firstValue, type SearchParams } from "@/lib/searchParams";

export const metadata: Metadata = { title: "Online request" };

interface BookingRequestPageProps {
  params: Promise<{ requestId: string }>;
  searchParams: SearchParams;
}

export default async function BookingRequestPage({ params, searchParams }: BookingRequestPageProps): Promise<ReactElement> {
  const [clinic, { requestId }, query] = await Promise.all([requirePageClinic(), params, searchParams]);
  if (!clinic.permissions.has("appointments.read")) return <NoAccess />;
  const request = await getBookingRequest(clinic.id, requestId);
  if (!request) notFound();
  const canReadPatients = clinic.permissions.has("patients.read");
  const patientId = firstValue(query.patient);
  const [names, matches, registered] = await Promise.all([
    getPeopleNames(clinic.id),
    canReadPatients ? findDuplicates({ clinicId: clinic.id, fullName: request.full_name, phone: request.phone_e164, cnic: "" }) : [],
    canReadPatients && patientId ? getPatient(clinic.id, patientId) : null,
  ]);
  const hasPassed = new Date(request.starts_at) < new Date();
  const details: [label: string, value: string][] = [
    ["Name given", request.full_name],
    ["Phone", formatPhone(request.phone_e164)],
    ["Time", `${formatDay(getLocalParts(request.starts_at, clinic.timezone).day, { weekday: "long", day: "numeric", month: "long" })}, ${formatTime(request.starts_at, clinic.timezone)}`],
    ["Doctor", names.get(request.doctor_id) ?? "Former doctor"],
    ["Service", request.services?.name ?? "Service"],
    ["Sent", formatDateTime(request.created_at, clinic.timezone)],
  ];
  return (
    <>
      <PageHeader icon={CalendarClock} title="Online request" description="Anyone can send a request, so check who it is before you confirm." back={{ href: "/app/booking-requests", label: "Online requests" }} />
      <Card className="max-w-3xl">
        <dl className="mb-6 grid gap-4 sm:grid-cols-2">
          {details.map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-xs text-muted">{label}</dt><dd className="font-medium break-words">{value}</dd></div>)}
        </dl>
        {request.status !== "waiting" ? <Notice tone={request.status === "confirmed" ? "success" : "warning"}>{request.status === "confirmed" ? "This request was confirmed." : "This request was declined."}</Notice> : (
          <>
            {hasPassed ? <div className="mb-5"><Notice tone="warning">This time has passed, so it can no longer be confirmed.</Notice></div> : null}
            <BookingRequestDecision
              clinicId={clinic.id}
              requestId={request.id}
              initialPatient={registered?.status === "active" ? { id: registered.id, name: registered.full_name, number: registered.patient_number } : null}
              suggestions={matches.filter(({ status }) => status === "active").map((match) => ({ id: match.id, name: match.full_name, number: match.patient_number }))}
              canConfirm={!hasPassed && canReadPatients && clinic.permissions.has("appointments.create")}
              canRegister={clinic.permissions.has("patients.create")}
              canDecline={clinic.permissions.has("appointments.update")}
            />
          </>
        )}
      </Card>
    </>
  );
}
