import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactElement, ReactNode } from "react";

import { Avatar } from "@/components/shared/Avatar";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { NoAccess } from "@/components/shared/StateMessage";
import { PatientTabs } from "@/features/patients/components/PatientTabs";
import { GENDER_LABELS, PATIENT_STATUS } from "@/features/patients/labels";
import { getPatient } from "@/features/patients/repositories/patient.repository";
import { requirePageClinic } from "@/lib/auth/guards";
import { formatAge, getToday } from "@/lib/dates/format";

interface PatientLayoutProps {
  children: ReactNode;
  params: Promise<{ patientId: string }>;
}

export default async function PatientLayout({ children, params }: PatientLayoutProps): Promise<ReactElement> {
  const clinic = await requirePageClinic();
  if (!clinic.permissions.has("patients.read")) return <NoAccess />;
  const patient = await getPatient(clinic.id, (await params).patientId);
  if (!patient) notFound();
  const base = `/app/patients/${patient.id}`;
  const facts = [
    patient.patient_number,
    patient.gender === "unknown" ? null : GENDER_LABELS[patient.gender],
    patient.date_of_birth ? formatAge(patient.date_of_birth, patient.dob_is_estimated, getToday(clinic.timezone)) : null,
  ];
  return (
    <>
      <div className="space-y-3">
        <Link className="inline-flex items-center gap-1.5 rounded-lg py-1 font-semibold text-primary hover:text-secondary" href="/app/patients"><ArrowLeft aria-hidden="true" size={16} />Patients</Link>
        <div className="flex flex-wrap items-center gap-4">
          <Avatar name={patient.full_name} />
          <div className="min-w-0 flex-1">
            <h1 className="flex flex-wrap items-center gap-3 text-2xl font-extrabold tracking-tight break-words">{patient.full_name}{patient.status === "active" ? null : <StatusBadge {...PATIENT_STATUS[patient.status]} />}</h1>
            <p className="mt-0.5 text-muted">{facts.filter(Boolean).join(" · ")}</p>
          </div>
        </div>
      </div>
      <PatientTabs
        tabs={[
          { href: base, label: "Overview" },
          ...(clinic.permissions.has("appointments.read") ? [{ href: `${base}/appointments`, label: "Appointments" }] : []),
          ...(clinic.permissions.has("consultations.read") ? [{ href: `${base}/visits`, label: "Visits" }] : []),
          ...(clinic.permissions.has("consultations.read") ? [{ href: `${base}/history`, label: "Medical history" }] : []),
          ...(clinic.permissions.has("documents.read") ? [{ href: `${base}/documents`, label: "Documents" }] : []),
          ...(clinic.permissions.has("invoices.read") ? [{ href: `${base}/billing`, label: "Billing" }] : []),
          { href: `${base}/forms`, label: "Forms" },
          { href: `${base}/consent`, label: "Consent" },
        ]}
      />
      {children}
    </>
  );
}
