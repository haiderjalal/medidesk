import { ClipboardPen, FileText, History, Layers, Pill } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { Notice } from "@/components/shared/Notice";
import { NoAccess } from "@/components/shared/StateMessage";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
import { AmendNoteForm } from "@/features/consultations/components/AmendNoteForm";
import { ConsultationEditor } from "@/features/consultations/components/ConsultationEditor";
import { NoteView } from "@/features/consultations/components/NoteView";
import { PatientContext } from "@/features/consultations/components/PatientContext";
import { PrescriptionLinks } from "@/features/consultations/components/PrescriptionLinks";
import { VisitList } from "@/features/consultations/components/VisitList";
import { CONSULTATION_STATUS } from "@/features/consultations/note";
import { listPatientVisits, openConsultation } from "@/features/consultations/repositories/consultation.repository";
import { GENDER_LABELS } from "@/features/patients/labels";
import { openMedicalBackground } from "@/features/patients/repositories/medical.repository";
import { getPatient } from "@/features/patients/repositories/patient.repository";
import { listIntakeResponses } from "@/features/intake/repositories/intake.repository";
import { ShareButton } from "@/features/portal/components/ShareButton";
import { listSharedRecords } from "@/features/portal/repositories/portalAccess.repository";
import { NewPrescriptionButton } from "@/features/prescriptions/components/NewPrescriptionButton";
import { listTemplates } from "@/features/templates/repositories/template.repository";
import { getPeopleNames } from "@/features/staff/repositories/people.repository";
import { requirePageClinic, requirePageUser } from "@/lib/auth/guards";
import { formatAge, formatDateTime, getToday } from "@/lib/dates/format";

export const metadata: Metadata = { title: "Consultation" };

const LATEST_VISITS = { page: 1, pageSize: 3 };

export default async function ConsultationPage({ params }: { params: Promise<{ consultationId: string }> }): Promise<ReactElement> {
  const [user, clinic] = await Promise.all([requirePageUser(), requirePageClinic()]);
  if (!clinic.permissions.has("consultations.read") || !clinic.permissions.has("patients.read")) return <NoAccess />;
  const consultation = await openConsultation(clinic.id, (await params).consultationId);
  if (!consultation) notFound();
  const [patient, background, visits, names, shared, forms, templates] = await Promise.all([
    getPatient(clinic.id, consultation.patient_id),
    openMedicalBackground(clinic.id, consultation.patient_id),
    listPatientVisits(clinic.id, consultation.patient_id, LATEST_VISITS, consultation.id),
    getPeopleNames(clinic.id),
    listSharedRecords(clinic.id, consultation.patient_id, "consultation"),
    listIntakeResponses(clinic.id, consultation.patient_id),
    consultation.status === "open" ? listTemplates(clinic.id) : [],
  ]);
  if (!patient) notFound();
  const isMine = consultation.doctor_id === user.id && clinic.isDoctor;
  const canEdit = isMine && consultation.status === "open" && clinic.permissions.has("consultations.create");
  const canPrescribe = isMine && consultation.status !== "cancelled" && clinic.permissions.has("prescriptions.create") && clinic.permissions.has("prescriptions.read");
  const hasDraftPrescription = consultation.prescriptions.some(({ status }) => status === "draft");
  const [latest, ...older] = consultation.versions;
  const facts = [
    patient.patient_number,
    patient.gender === "unknown" ? null : GENDER_LABELS[patient.gender],
    patient.date_of_birth ? formatAge(patient.date_of_birth, patient.dob_is_estimated, getToday(clinic.timezone)) : null,
    formatDateTime(consultation.started_at, clinic.timezone),
    isMine ? null : names.get(consultation.doctor_id) ?? "Former doctor",
  ];
  const prescriptions = <PrescriptionLinks prescriptions={consultation.prescriptions} emptyText="None written." />;
  return (
    <>
      <PageHeader
        icon={ClipboardPen}
        title={patient.full_name}
        description={facts.filter(Boolean).join(" · ")}
        back={{ href: `/app/patients/${patient.id}/visits`, label: "Patient's visits" }}
        action={<StatusBadge {...CONSULTATION_STATUS[consultation.status]} />}
      />
      <div className="grid items-start gap-6 *:min-w-0 lg:grid-cols-[1.7fr_1fr]">
        {canEdit ? (
          <ConsultationEditor
            key={consultation.template.id}
            clinicId={clinic.id}
            consultationId={consultation.id}
            revision={consultation.revision}
            content={consultation.draft}
            template={consultation.template}
            templates={templates.filter(({ source, archived }) => source !== "starter" && !archived).map(({ id, name }) => ({ id, name }))}
            canSign={clinic.permissions.has("consultations.sign")}
            canPrescribe={canPrescribe}
            hasDraftPrescription={hasDraftPrescription}
          >
            {prescriptions}
          </ConsultationEditor>
        ) : (
          <div className="space-y-6">
            {consultation.status === "open" ? <Notice tone="warning">This note is not signed yet and may still change.</Notice> : null}
            {consultation.status === "cancelled" ? <Notice tone="warning">This consultation was cancelled: {consultation.cancelled_reason}</Notice> : null}
            <Card
              title={latest && latest.version > 1 ? `Note, corrected (version ${latest.version})` : "Note"}
              description={latest ? `Signed by ${latest.author_name}, ${formatDateTime(latest.created_at, clinic.timezone)}` : undefined}
              icon={FileText}
            >
              <div className="space-y-5">
                {latest?.reason ? <Notice tone="warning">Reason for the correction: {latest.reason}</Notice> : null}
                <NoteView content={latest?.content ?? consultation.draft} template={consultation.template} />
                {latest ? (
                  <div className="flex flex-wrap items-center gap-3 border-t border-line pt-5">
                    <ShareButton clinicId={clinic.id} kind="consultation" recordId={consultation.id} name="this note" isShared={shared.has(consultation.id)} canShare={clinic.isWritable} />
                    {shared.has(consultation.id) ? <StatusBadge tone="success" label="Shared with patient" /> : null}
                  </div>
                ) : null}
              </div>
            </Card>
            {latest && isMine && clinic.permissions.has("consultations.sign") ? <AmendNoteForm key={latest.version} clinicId={clinic.id} consultationId={consultation.id} version={latest.version} content={latest.content} template={consultation.template} /> : null}
            {older.length > 0 ? (
              <Card title="Earlier versions" icon={Layers} accent="var(--color-lavender)">
                <ul className="space-y-3">
                  {older.map((version) => (
                    <li key={version.version}>
                      <Disclosure label={`Version ${version.version}, ${formatDateTime(version.created_at, clinic.timezone)}`}>
                        <div className="space-y-4 rounded-xl border border-line p-4">{version.reason ? <p className="text-muted">Reason: {version.reason}</p> : null}<NoteView content={version.content} template={consultation.template} /></div>
                      </Disclosure>
                    </li>
                  ))}
                </ul>
              </Card>
            ) : null}
            {clinic.permissions.has("prescriptions.read") ? (
              <Card title="Prescriptions" icon={Pill} accent="var(--color-teal)" action={canPrescribe && !hasDraftPrescription ? <NewPrescriptionButton clinicId={clinic.id} consultationId={consultation.id} /> : null}>{prescriptions}</Card>
            ) : null}
          </div>
        )}
        <aside aria-label="About the patient" className="space-y-6">
          {forms.some(({ status }) => status === "submitted") ? <Notice tone="warning">The patient answered an intake form. <Link className="link" href={`/app/patients/${patient.id}/forms`}>Open forms</Link></Notice> : null}
          <PatientContext patientId={patient.id} background={background} />
          <Card title="Earlier visits" icon={History} accent="var(--color-electric)">
            <VisitList visits={visits.items} names={names} timezone={clinic.timezone} />
            {visits.total > LATEST_VISITS.pageSize ? <Link className="link mt-3 inline-block py-1" href={`/app/patients/${patient.id}/visits`}>See all visits</Link> : null}
          </Card>
        </aside>
      </div>
    </>
  );
}
