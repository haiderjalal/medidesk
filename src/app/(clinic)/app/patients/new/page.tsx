import { UserPlus } from "lucide-react";
import type { Metadata } from "next";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { NoAccess } from "@/components/shared/StateMessage";
import { Card } from "@/components/ui/card";
import { PatientForm } from "@/features/patients/components/PatientForm";
import { requirePageClinic } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Register patient" };

export default async function NewPatientPage(): Promise<ReactElement> {
  const clinic = await requirePageClinic();
  if (!clinic.permissions.has("patients.create")) return <NoAccess />;
  return (
    <>
      <PageHeader icon={UserPlus} title="Register patient" description="A name is enough to start. You can add the rest later." back={{ href: "/app/patients", label: "Patients" }} />
      <Card>
        <PatientForm values={{ clinicId: clinic.id, fullName: "", gender: "unknown", dateOfBirth: "", dobIsEstimated: false, phone: "", email: "", address: "", city: "", cnic: "", confirmDuplicate: false }} />
      </Card>
    </>
  );
}
