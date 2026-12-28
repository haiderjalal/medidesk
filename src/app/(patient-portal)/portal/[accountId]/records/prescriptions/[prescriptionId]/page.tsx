import { Pill } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { Notice } from "@/components/shared/Notice";
import { PrintButton } from "@/components/shared/PrintButton";
import { requirePagePortal } from "@/features/portal/portalGuard";
import { openMyPrescription } from "@/features/portal/repositories/portal.repository";
import { PrescriptionSheet } from "@/features/prescriptions/components/PrescriptionSheet";

export const metadata: Metadata = { title: "Prescription" };

export default async function PortalPrescriptionPage({ params }: { params: Promise<{ accountId: string; prescriptionId: string }> }): Promise<ReactElement> {
  const { accountId, prescriptionId } = await params;
  const { id, clinic } = await requirePagePortal(accountId);
  const prescription = await openMyPrescription(id, prescriptionId);
  if (!prescription) notFound();
  return (
    <>
      <div className="space-y-4 print:hidden">
        <PageHeader icon={Pill} title="Prescription" description={prescription.number} back={{ href: `/portal/${id}/records`, label: "Records" }} action={<PrintButton />} />
        {prescription.status === "voided" ? <Notice tone="danger">The doctor cancelled this prescription. Do not use it. Contact the clinic if you have questions.</Notice> : null}
      </div>
      <PrescriptionSheet prescription={prescription} timezone={clinic.timezone} />
    </>
  );
}
