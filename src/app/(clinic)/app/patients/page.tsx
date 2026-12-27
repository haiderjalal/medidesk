import { ContactRound, UserPlus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { NoAccess } from "@/components/shared/StateMessage";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PatientDirectory } from "@/features/patients/components/PatientDirectory";
import { PATIENTS_PER_PAGE, searchPatients } from "@/features/patients/repositories/patient.repository";
import { requirePageClinic } from "@/lib/auth/guards";
import { getToday } from "@/lib/dates/format";

export const metadata: Metadata = { title: "Patients" };

export default async function PatientsPage(): Promise<ReactElement> {
  const clinic = await requirePageClinic();
  if (!clinic.permissions.has("patients.read")) return <NoAccess />;
  const initial = await searchPatients({ clinicId: clinic.id, query: "", status: "active", page: 1 });
  return (
    <>
      <PageHeader
        icon={ContactRound}
        title="Patients"
        description="Newest first. Search to find anyone."
        action={clinic.permissions.has("patients.create") ? <Button asChild><Link href="/app/patients/new"><UserPlus aria-hidden="true" />Register patient</Link></Button> : null}
      />
      <Card><PatientDirectory clinicId={clinic.id} today={getToday(clinic.timezone)} pageSize={PATIENTS_PER_PAGE} initial={initial} /></Card>
    </>
  );
}
