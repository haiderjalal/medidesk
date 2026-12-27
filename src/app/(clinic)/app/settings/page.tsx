import { Building2 } from "lucide-react";
import type { Metadata } from "next";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/card";
import { ClinicProfileForm } from "@/features/clinics/components/ClinicProfileForm";
import { getClinicProfile } from "@/features/clinics/repositories/clinic.repository";
import { requirePageClinic } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Clinic details" };

export default async function SettingsPage(): Promise<ReactElement> {
  const clinic = await requirePageClinic();
  const profile = await getClinicProfile(clinic.id);
  return (
    <>
      <PageHeader icon={Building2} title="Clinic details" description="How your clinic appears and can be reached." />
      <Card className="max-w-3xl">
        <ClinicProfileForm
          isDisabled={!clinic.permissions.has("clinic.settings.manage")}
          values={{
            clinicId: clinic.id,
            name: profile.name,
            email: profile.email ?? "",
            phone: profile.phone ?? "",
            address: profile.address ?? "",
            city: profile.city ?? "",
            province: profile.province ?? "",
          }}
        />
      </Card>
    </>
  );
}
