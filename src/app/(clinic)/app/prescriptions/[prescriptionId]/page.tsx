import { Pill } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { Notice } from "@/components/shared/Notice";
import { NoAccess } from "@/components/shared/StateMessage";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card } from "@/components/ui/card";
import { PatientContext } from "@/features/consultations/components/PatientContext";
import { openMedicalBackground } from "@/features/patients/repositories/medical.repository";
import { getPatient } from "@/features/patients/repositories/patient.repository";
import { ShareButton } from "@/features/portal/components/ShareButton";
import { listSharedRecords } from "@/features/portal/repositories/portalAccess.repository";
import { AllergyWarnings } from "@/features/prescriptions/components/AllergyWarnings";
import { PrescriptionActions } from "@/features/prescriptions/components/PrescriptionActions";
import { PrescriptionEditor } from "@/features/prescriptions/components/PrescriptionEditor";
import { PrescriptionSheet } from "@/features/prescriptions/components/PrescriptionSheet";
import { PRESCRIPTION_STATUS } from "@/features/prescriptions/labels";
import { listMedicineSuggestions, listPrescriptionSets } from "@/features/prescriptions/repositories/medicine.repository";
import { openPrescription } from "@/features/prescriptions/repositories/prescription.repository";
import { getDoctorProfile } from "@/features/staff/repositories/doctorProfile.repository";
import { requirePageClinic, requirePageUser } from "@/lib/auth/guards";
import { formatDateTime } from "@/lib/dates/format";

// Without a name: this title becomes the suggested file name of a PDF.
export const metadata: Metadata = { title: "Prescription" };

export default async function PrescriptionPage({ params }: { params: Promise<{ prescriptionId: string }> }): Promise<ReactElement> {
  const [user, clinic] = await Promise.all([requirePageUser(), requirePageClinic()]);
  if (!clinic.permissions.has("prescriptions.read") || !clinic.permissions.has("patients.read")) return <NoAccess />;
  const prescription = await openPrescription(clinic.id, (await params).prescriptionId);
  if (!prescription) notFound();
  const canReadNotes = clinic.permissions.has("consultations.read");
  const isMine = prescription.doctor_id === user.id && clinic.isDoctor;
  const canEdit = prescription.status === "draft" && isMine && clinic.permissions.has("prescriptions.create");
  const [patient, editorData] = await Promise.all([
    getPatient(clinic.id, prescription.patient_id),
    canEdit
      ? Promise.all([
          canReadNotes ? openMedicalBackground(clinic.id, prescription.patient_id) : null,
          listMedicineSuggestions(clinic.id),
          listPrescriptionSets(clinic.id),
          getDoctorProfile(clinic.id, user.id),
        ])
      : null,
  ]);
  if (!patient) notFound();
  const header = (
    <div className="print:hidden">
      <PageHeader
        icon={Pill}
        title={patient.full_name}
        description={prescription.status === "draft" ? "New prescription" : prescription.number}
        back={canReadNotes ? { href: `/app/consultations/${prescription.consultation_id}`, label: "Consultation" } : undefined}
        action={<StatusBadge {...PRESCRIPTION_STATUS[prescription.status]} />}
      />
    </div>
  );

  if (prescription.status !== "draft") {
    const { replaces, replaced_by: replacedBy, issued } = prescription;
    const isShared = (await listSharedRecords(clinic.id, patient.id, "prescription")).has(prescription.id);
    return (
      <>
        {header}
        <PrescriptionActions clinicId={clinic.id} prescriptionId={prescription.id} canVoid={prescription.status === "signed" && isMine && clinic.permissions.has("prescriptions.sign")} />
        <div className="flex flex-wrap items-center gap-3 empty:hidden print:hidden">
          <ShareButton clinicId={clinic.id} kind="prescription" recordId={prescription.id} name={prescription.number} isShared={isShared} canShare={clinic.isWritable && prescription.status === "signed"} />
          {isShared ? <StatusBadge tone="success" label="Shared with patient" /> : null}
        </div>
        <div className="space-y-3 empty:hidden print:hidden">
          {prescription.status === "voided" ? <Notice tone="danger">Voided {formatDateTime(prescription.voided_at, clinic.timezone)}: {prescription.void_reason}{replacedBy ? <> <Link className="link" href={`/app/prescriptions/${replacedBy.id}`}>Open its replacement</Link></> : null}</Notice> : null}
          {replaces ? <p className="text-muted">Replaces <Link className="link" href={`/app/prescriptions/${replaces.id}`}>{replaces.number}</Link>.</p> : null}
          <AllergyWarnings warnings={issued.warnings} />
          {issued.allergy_reason ? <p className="break-words"><span className="font-semibold">Doctor&apos;s reason:</span> {issued.allergy_reason} <span className="text-muted">(not printed)</span></p> : null}
        </div>
        <PrescriptionSheet prescription={prescription} timezone={clinic.timezone} />
      </>
    );
  }

  if (!editorData) {
    return (
      <>
        {header}
        <Notice tone="warning">This is an unsigned draft. It may still change and cannot be printed.</Notice>
        <Card title="Medicines" icon={Pill} accent="var(--color-teal)">
          {prescription.items.length === 0 ? <p className="text-muted">None added yet.</p> : (
            <ol className="list-decimal space-y-2 ps-5">{prescription.items.map((item, index) => <li key={index} dir="auto" className="break-words">{Object.values(item).filter(Boolean).join(", ")}</li>)}</ol>
          )}
        </Card>
      </>
    );
  }
  const [background, medicines, sets, profile] = editorData;
  return (
    <>
      {header}
      {profile?.registration_number ? null : <Notice tone="warning">Your registration number is missing, so you cannot sign yet. A clinic owner can add it under Staff.</Notice>}
      <div className="grid items-start gap-6 *:min-w-0 lg:grid-cols-[1.7fr_1fr]">
        <PrescriptionEditor
          clinicId={clinic.id}
          prescriptionId={prescription.id}
          consultationId={prescription.consultation_id}
          revision={prescription.revision}
          advice={prescription.advice}
          items={prescription.items}
          warnings={prescription.warnings}
          medicines={medicines}
          sets={sets}
          canSign={clinic.permissions.has("prescriptions.sign")}
        />
        {background ? <aside aria-label="About the patient" className="space-y-6"><PatientContext patientId={patient.id} background={background} /></aside> : null}
      </div>
    </>
  );
}
