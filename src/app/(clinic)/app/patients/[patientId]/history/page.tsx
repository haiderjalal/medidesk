import { HeartPulse, Pill, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";

import { NoAccess } from "@/components/shared/StateMessage";
import { Card } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
import { AllergyForm, HistoryForm, MedicationForm } from "@/features/patients/components/MedicalForms";
import { MedicalList } from "@/features/patients/components/MedicalList";
import { HISTORY_LABELS, SEVERITY_LABELS } from "@/features/patients/labels";
import { openMedicalBackground } from "@/features/patients/repositories/medical.repository";
import { getPatientWith } from "@/features/patients/repositories/patient.repository";
import { getPeopleNames } from "@/features/staff/repositories/people.repository";
import { requirePageClinic } from "@/lib/auth/guards";
import { formatCalendarDate, formatDate } from "@/lib/dates/format";

export const metadata: Metadata = { title: "Medical history" };

export default async function MedicalHistoryPage({ params }: { params: Promise<{ patientId: string }> }): Promise<ReactElement> {
  const clinic = await requirePageClinic();
  if (!clinic.permissions.has("patients.read") || !clinic.permissions.has("consultations.read")) return <NoAccess />;
  const { patientId } = await params;
  const found = await getPatientWith(clinic.id, patientId, () => Promise.all([openMedicalBackground(clinic.id, patientId), getPeopleNames(clinic.id)]));
  if (!found) notFound();
  const { records: [background, names] } = found;
  const canEdit = clinic.permissions.has("consultations.create");
  const recorded = (entry: { recorded_by: string; created_at: string }) => `Recorded by ${names.get(entry.recorded_by) ?? "a former member"}, ${formatDate(entry.created_at, clinic.timezone)}`;
  const reference = { clinicId: clinic.id, patientId: patientId };
  return (
    <div className="space-y-6">
      <Card title="Allergies" icon={TriangleAlert} accent="var(--color-danger)">
        <MedicalList
          {...reference}
          kind="allergy"
          canEdit={canEdit}
          emptyText="No allergies recorded. Ask the patient: this does not mean there are none."
          items={background.allergies.map((entry) => ({
            id: entry.id,
            title: entry.substance,
            detail: entry.reaction ?? "",
            recorded: recorded(entry),
            status: entry.status,
            badge: { label: SEVERITY_LABELS[entry.severity], tone: entry.severity === "severe" ? "danger" : "warning" },
          }))}
        />
        {canEdit ? <Disclosure label="Record an allergy"><AllergyForm {...reference} /></Disclosure> : null}
      </Card>
      <Card title="Current medicines" description="What the patient already takes, including from elsewhere." icon={Pill} accent="var(--color-teal)">
        <MedicalList
          {...reference}
          kind="medication"
          canEdit={canEdit}
          emptyText="No medicines recorded."
          items={background.medications.map((entry) => ({
            id: entry.id,
            title: entry.name,
            detail: [entry.dosage, entry.started_on && `since ${formatCalendarDate(entry.started_on)}`, entry.stopped_on && `stopped ${formatCalendarDate(entry.stopped_on)}`].filter(Boolean).join(", "),
            recorded: recorded(entry),
            status: entry.status,
          }))}
        />
        {canEdit ? <Disclosure label="Record a medicine"><MedicationForm {...reference} /></Disclosure> : null}
      </Card>
      <Card title="Medical history" icon={HeartPulse} accent="var(--color-coral)">
        <MedicalList
          {...reference}
          kind="history"
          canEdit={canEdit}
          emptyText="Nothing recorded."
          items={background.history.map((entry) => ({
            id: entry.id,
            title: entry.description,
            detail: entry.onset ? `Since ${entry.onset}` : "",
            recorded: recorded(entry),
            status: entry.status,
            badge: { label: HISTORY_LABELS[entry.category], tone: "neutral" },
          }))}
        />
        {canEdit ? <Disclosure label="Add to history"><HistoryForm {...reference} /></Disclosure> : null}
      </Card>
    </div>
  );
}
