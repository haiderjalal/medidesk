import { ClipboardPen } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";

import { Pagination } from "@/components/shared/Pagination";
import { NoAccess } from "@/components/shared/StateMessage";
import { Card } from "@/components/ui/card";
import { StartConsultationButton } from "@/features/consultations/components/StartConsultationButton";
import { VisitList } from "@/features/consultations/components/VisitList";
import { listPatientVisits } from "@/features/consultations/repositories/consultation.repository";
import { getPatientWith } from "@/features/patients/repositories/patient.repository";
import { getPeopleNames } from "@/features/staff/repositories/people.repository";
import { requirePageClinic } from "@/lib/auth/guards";
import { parsePage, type SearchParams } from "@/lib/searchParams";

export const metadata: Metadata = { title: "Patient visits" };

const PAGE_SIZE = 20;

interface PatientVisitsPageProps {
  params: Promise<{ patientId: string }>;
  searchParams: SearchParams;
}

export default async function PatientVisitsPage({ params, searchParams }: PatientVisitsPageProps): Promise<ReactElement> {
  const clinic = await requirePageClinic();
  if (!clinic.permissions.has("patients.read") || !clinic.permissions.has("consultations.read")) return <NoAccess />;
  const { patientId } = await params;
  const page = parsePage((await searchParams).page);
  const found = await getPatientWith(clinic.id, patientId, () => Promise.all([listPatientVisits(clinic.id, patientId, { page, pageSize: PAGE_SIZE }), getPeopleNames(clinic.id)]));
  if (!found) notFound();
  const { patient, records: [{ items, total }, names] } = found;
  const canStart = clinic.isDoctor && clinic.permissions.has("consultations.create") && patient.status === "active";
  return (
    <div className="space-y-6">
      <Card title="Visits" description="Consultations and prescriptions, latest first." icon={ClipboardPen} accent="var(--color-teal)" action={canStart ? <StartConsultationButton clinicId={clinic.id} patientId={patient.id} /> : null}>
        <VisitList visits={items} names={names} timezone={clinic.timezone} />
      </Card>
      <Pagination basePath={`/app/patients/${patient.id}/visits`} page={page} pageSize={PAGE_SIZE} total={total} />
    </div>
  );
}
