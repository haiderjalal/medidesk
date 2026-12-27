import { Stethoscope } from "lucide-react";
import type { Metadata } from "next";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/card";
import { SpecialtiesForm } from "@/features/clinics/components/SpecialtiesForm";
import { listClinicSpecialtyIds, listSpecialties } from "@/features/clinics/repositories/setup.repository";
import { requirePageClinic } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Specialties" };

export default async function SpecialtiesPage(): Promise<ReactElement> {
  const clinic = await requirePageClinic();
  const [specialties, specialtyIds] = await Promise.all([listSpecialties(), listClinicSpecialtyIds(clinic.id)]);
  return (
    <>
      <PageHeader icon={Stethoscope} title="Specialties" description="What your clinic offers." />
      <Card>
        <SpecialtiesForm specialties={specialties} values={{ clinicId: clinic.id, specialtyIds }} isDisabled={!clinic.permissions.has("clinic.settings.manage")} />
      </Card>
    </>
  );
}
