import { CalendarDays } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";

import { Pagination } from "@/components/shared/Pagination";
import { NoAccess } from "@/components/shared/StateMessage";
import { Card } from "@/components/ui/card";
import { PatientAppointmentList } from "@/features/appointments/components/PatientAppointmentList";
import { listPatientAppointments } from "@/features/appointments/repositories/appointment.repository";
import { getPatientWith } from "@/features/patients/repositories/patient.repository";
import { getPeopleNames } from "@/features/staff/repositories/people.repository";
import { requirePageClinic } from "@/lib/auth/guards";
import { parsePage, type SearchParams } from "@/lib/searchParams";

export const metadata: Metadata = { title: "Patient appointments" };

const PAGE_SIZE = 20;

interface PatientAppointmentsPageProps {
  params: Promise<{ patientId: string }>;
  searchParams: SearchParams;
}

export default async function PatientAppointmentsPage({ params, searchParams }: PatientAppointmentsPageProps): Promise<ReactElement> {
  const clinic = await requirePageClinic();
  if (!clinic.permissions.has("patients.read") || !clinic.permissions.has("appointments.read")) return <NoAccess />;
  const { patientId } = await params;
  const page = parsePage((await searchParams).page);
  const found = await getPatientWith(clinic.id, patientId, () => Promise.all([listPatientAppointments(clinic.id, patientId, { page, pageSize: PAGE_SIZE }), getPeopleNames(clinic.id)]));
  if (!found) notFound();
  const { records: [{ items, total }, names] } = found;
  return (
    <div className="space-y-6">
      <Card title="Appointments" description="Latest first, including cancelled ones." icon={CalendarDays} accent="var(--color-electric)">
        <PatientAppointmentList appointments={items} names={names} timezone={clinic.timezone} />
      </Card>
      <Pagination basePath={`/app/patients/${patientId}/appointments`} page={page} pageSize={PAGE_SIZE} total={total} />
    </div>
  );
}
