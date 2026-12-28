import { FolderHeart } from "lucide-react";
import type { Metadata } from "next";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/card";
import { PortalRecordList } from "@/features/portal/components/PortalRecordList";
import { requirePagePortal } from "@/features/portal/portalGuard";
import { listMyRecords } from "@/features/portal/repositories/portal.repository";

export const metadata: Metadata = { title: "Records" };

export default async function PortalRecordsPage({ params }: { params: Promise<{ accountId: string }> }): Promise<ReactElement> {
  const { id, clinic } = await requirePagePortal((await params).accountId);
  return (
    <>
      <PageHeader icon={FolderHeart} title="Records" description="What your clinic has shared with you. It may hold more." />
      <Card><PortalRecordList accountId={id} records={await listMyRecords(id)} timezone={clinic.timezone} /></Card>
    </>
  );
}
