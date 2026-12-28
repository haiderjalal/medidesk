import { FileSignature } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";

import { Pagination } from "@/components/shared/Pagination";
import { NoAccess } from "@/components/shared/StateMessage";
import { Card } from "@/components/ui/card";
import { ConsentList } from "@/features/patients/components/ConsentList";
import { getPatientWith, listConsents } from "@/features/patients/repositories/patient.repository";
import { getPeopleNames } from "@/features/staff/repositories/people.repository";
import { requirePageClinic } from "@/lib/auth/guards";
import { parsePage, type SearchParams } from "@/lib/searchParams";

export const metadata: Metadata = { title: "Consent" };

const PAGE_SIZE = 20;

interface PatientConsentPageProps {
  params: Promise<{ patientId: string }>;
  searchParams: SearchParams;
}

export default async function PatientConsentPage({ params, searchParams }: PatientConsentPageProps): Promise<ReactElement> {
  const clinic = await requirePageClinic();
  if (!clinic.permissions.has("patients.read")) return <NoAccess />;
  const { patientId } = await params;
  const page = parsePage((await searchParams).page);
  const found = await getPatientWith(clinic.id, patientId, () => Promise.all([listConsents(clinic.id, patientId, { page, pageSize: PAGE_SIZE }), getPeopleNames(clinic.id)]));
  if (!found) notFound();
  const { records: [{ items, total }, names] } = found;
  return (
    <div className="space-y-6">
      <Card title="Consent" description="Latest first. Entries cannot be edited: record a new one from the overview." icon={FileSignature} accent="var(--color-lavender)">
        <ConsentList consents={items} names={names} timezone={clinic.timezone} />
      </Card>
      <Pagination basePath={`/app/patients/${patientId}/consent`} page={page} pageSize={PAGE_SIZE} total={total} />
    </div>
  );
}
