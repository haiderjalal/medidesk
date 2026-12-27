import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";
import { z } from "zod";

import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/card";
import { DEFAULT_TIMEZONE } from "@/config/defaults";
import { ClinicStatusForm } from "@/features/platform-admin/components/ClinicStatusForm";
import { ExtendSubscriptionForm } from "@/features/platform-admin/components/ExtendSubscriptionForm";
import { getClinic } from "@/features/platform-admin/repositories/platform.repository";
import { requirePagePlatformAdmin } from "@/lib/auth/guards";
import { formatDate } from "@/lib/dates/format";

export const metadata: Metadata = { title: "Clinic" };

export default async function PlatformClinicPage({ params }: { params: Promise<{ id: string }> }): Promise<ReactElement> {
  await requirePagePlatformAdmin();
  const id = z.uuid().safeParse((await params).id);
  const clinic = id.success ? await getClinic(id.data) : null;
  if (!clinic) notFound();
  const [subscription] = clinic.subscriptions;
  return (
    <>
      <Link className="text-primary underline" href="/platform/clinics">Back to clinics</Link>
      <PageHeader title={clinic.name} description={[clinic.slug, clinic.city, clinic.email, clinic.phone].filter(Boolean).join(", ")} />
      <div className="grid gap-4 md:grid-cols-2">
        <Card title="Subscription" description={subscription ? `Status: ${subscription.status}. Ends ${formatDate(subscription.expires_at, DEFAULT_TIMEZONE)}.` : "No current subscription."}>
          <ExtendSubscriptionForm clinicId={clinic.id} />
        </Card>
        <Card title="Status" description={clinic.status === "active" ? "The clinic is active. Suspending makes it read-only." : "The clinic is suspended and read-only."}>
          <ClinicStatusForm key={clinic.status} clinicId={clinic.id} status={clinic.status} />
        </Card>
      </div>
    </>
  );
}
