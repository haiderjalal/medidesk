import { LifeBuoy } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { NoAccess } from "@/components/shared/StateMessage";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card } from "@/components/ui/card";
import { MessageThread } from "@/features/support/components/MessageThread";
import { ClinicReplyForm } from "@/features/support/components/ReplyForm";
import { CATEGORY_LABELS, SUPPORT_STATUS } from "@/features/support/labels";
import { openSupportRequest } from "@/features/support/repositories/support.repository";
import { isClinicContact, requirePageClinic } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Support request" };

export default async function SupportRequestPage({ params }: { params: Promise<{ requestId: string }> }): Promise<ReactElement> {
  const clinic = await requirePageClinic();
  if (!isClinicContact(clinic)) return <NoAccess />;
  const request = await openSupportRequest(clinic.id, (await params).requestId);
  if (!request) notFound();
  return (
    <>
      <PageHeader icon={LifeBuoy} title={request.subject} description={CATEGORY_LABELS[request.category]} back={{ href: "/app/settings/support", label: "Help and support" }} action={<StatusBadge {...SUPPORT_STATUS[request.status]} />} />
      <MessageThread messages={request.messages} timezone={clinic.timezone} />
      <Card title="Write again" className="max-w-2xl"><ClinicReplyForm clinicId={clinic.id} requestId={request.id} isClosed={request.status === "closed"} /></Card>
    </>
  );
}
