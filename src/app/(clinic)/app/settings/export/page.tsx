import { Download } from "lucide-react";
import type { Metadata } from "next";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { NoAccess } from "@/components/shared/StateMessage";
import { ExportPanel } from "@/features/dataExport/components/ExportPanel";
import { requirePageClinic } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Export records" };

export default async function ExportPage(): Promise<ReactElement> {
  const clinic = await requirePageClinic();
  if (clinic.roleKey !== "clinic_owner") return <NoAccess />;
  return (
    <>
      <PageHeader icon={Download} title="Export records" description="Your clinic's records as spreadsheet files, to keep or to move to other software." />
      <ExportPanel clinicId={clinic.id} />
    </>
  );
}
