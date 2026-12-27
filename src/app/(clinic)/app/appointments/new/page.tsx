import { CalendarPlus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { NoAccess, StateMessage } from "@/components/shared/StateMessage";
import { Card } from "@/components/ui/card";
import { BookingForm } from "@/features/appointments/components/BookingForm";
import { getPatient } from "@/features/patients/repositories/patient.repository";
import { listServices } from "@/features/services/repositories/service.repository";
import { listClinicPeople } from "@/features/staff/repositories/people.repository";
import { requirePageClinic, requirePageUser } from "@/lib/auth/guards";
import { isCalendarDay } from "@/lib/dates/calendar";
import { getToday } from "@/lib/dates/format";
import { formatMoney } from "@/lib/money";
import { firstValue, type SearchParams } from "@/lib/searchParams";

export const metadata: Metadata = { title: "Book appointment" };

export default async function NewAppointmentPage({ searchParams }: { searchParams: SearchParams }): Promise<ReactElement> {
  const [user, clinic, params] = await Promise.all([requirePageUser(), requirePageClinic(), searchParams]);
  if (!clinic.permissions.has("appointments.create") || !clinic.permissions.has("patients.read")) return <NoAccess />;
  const patientId = firstValue(params.patient);
  const [people, services, patient] = await Promise.all([
    listClinicPeople(clinic.id),
    listServices(clinic.id),
    patientId ? getPatient(clinic.id, patientId) : null,
  ]);
  const doctors = people
    .filter((person) => person.is_active_doctor)
    .map((person) => ({
      id: person.user_id,
      name: person.specialty ? `${person.full_name} (${person.specialty})` : person.full_name,
      services: services
        .filter((service) => service.active && service.doctorIds.includes(person.user_id))
        .map((service) => ({ id: service.id, label: `${service.name}, ${service.durationMinutes} min, ${formatMoney(service.feeMinor)}` })),
    }))
    .filter((doctor) => doctor.services.length > 0);
  const date = firstValue(params.date);
  return (
    <>
      <PageHeader icon={CalendarPlus} title="Book appointment" back={{ href: "/app/appointments", label: "Appointments" }} />
      {doctors.length === 0 ? (
        <StateMessage icon={CalendarPlus} title="Nothing can be booked yet">Add <Link className="link" href="/app/services">a service with a doctor</Link>, then set <Link className="link" href="/app/availability">working hours</Link>.</StateMessage>
      ) : (
        <Card>
          <BookingForm
            clinicId={clinic.id}
            timezone={clinic.timezone}
            today={getToday(clinic.timezone)}
            doctors={doctors}
            initialPatient={patient?.status === "active" ? { id: patient.id, name: patient.full_name, number: patient.patient_number } : null}
            initialDoctorId={user.id}
            initialDay={isCalendarDay(date) ? date : undefined}
          />
        </Card>
      )}
    </>
  );
}
