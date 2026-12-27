import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";

import { NoAccess } from "@/components/shared/StateMessage";
import { Card } from "@/components/ui/card";
import { PatientForm } from "@/features/patients/components/PatientForm";
import { getPatient } from "@/features/patients/repositories/patient.repository";
import { requirePageClinic } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Edit patient" };

export default async function EditPatientPage({ params }: { params: Promise<{ patientId: string }> }): Promise<ReactElement> {
  const clinic = await requirePageClinic();
  if (!clinic.permissions.has("patients.update")) return <NoAccess />;
  const patient = await getPatient(clinic.id, (await params).patientId);
  if (!patient) notFound();
  return (
    <Card title="Edit details">
      <PatientForm
        patientId={patient.id}
        values={{
          clinicId: clinic.id,
          fullName: patient.full_name,
          gender: patient.gender,
          dateOfBirth: patient.date_of_birth ?? "",
          dobIsEstimated: patient.dob_is_estimated,
          phone: patient.phone_e164 ?? "",
          email: patient.email ?? "",
          address: patient.address ?? "",
          city: patient.city ?? "",
          cnic: "",
          confirmDuplicate: false,
        }}
      />
    </Card>
  );
}
