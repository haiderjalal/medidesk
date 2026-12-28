import { Globe } from "lucide-react";
import type { Metadata } from "next";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { CopyLink } from "@/components/shared/CopyLink";
import { NoAccess } from "@/components/shared/StateMessage";
import { Card } from "@/components/ui/card";
import { PublicPageForm } from "@/features/onlineBooking/components/PublicPageForm";
import { getPublicPageSettings } from "@/features/onlineBooking/repositories/bookingRequest.repository";
import { listClinicPeople } from "@/features/staff/repositories/people.repository";
import { requirePageClinic } from "@/lib/auth/guards";
import { getEnv } from "@/lib/env";

export const metadata: Metadata = { title: "Public page" };

export default async function PublicPageSettings(): Promise<ReactElement> {
  const clinic = await requirePageClinic();
  if (!clinic.permissions.has("clinic.settings.manage")) return <NoAccess />;
  const [settings, people] = await Promise.all([getPublicPageSettings(clinic.id), listClinicPeople(clinic.id)]);
  const doctors = people.filter((person) => person.is_active_doctor).map((person) => ({ id: person.user_id, name: person.full_name }));
  return (
    <>
      <PageHeader icon={Globe} title="Public page" description="A page you can share, where patients can ask for an appointment." />
      {settings.isPublic ? <Card title="Your page's address" className="max-w-3xl"><CopyLink link={new URL(`/clinics/${settings.slug}`, getEnv().SITE_URL).toString()} /></Card> : null}
      <Card className="max-w-3xl">
        <PublicPageForm
          isDisabled={!clinic.isWritable}
          doctors={doctors}
          values={{ clinicId: clinic.id, isPublic: settings.isPublic, onlineBooking: settings.onlineBooking, doctorIds: settings.doctorIds.filter((id) => doctors.some((doctor) => doctor.id === id)) }}
        />
      </Card>
    </>
  );
}
