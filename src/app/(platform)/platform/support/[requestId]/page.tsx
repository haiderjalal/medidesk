import { LifeBuoy } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card } from "@/components/ui/card";
import { DEFAULT_TIMEZONE } from "@/config/defaults";
import { MessageThread } from "@/features/support/components/MessageThread";
import { SupportReplyForm } from "@/features/support/components/ReplyForm";
import { CATEGORY_LABELS, SUPPORT_STATUS } from "@/features/support/labels";
import { openPlatformSupport } from "@/features/support/repositories/support.repository";
import { requirePagePlatformAdmin } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Support request" };

export default async function PlatformSupportRequestPage({ params }: { params: Promise<{ requestId: string }> }): Promise<ReactElement> {
  await requirePagePlatformAdmin();
  const request = await openPlatformSupport((await params).requestId);
  if (!request) notFound();
  return (
    <>
      <PageHeader icon={LifeBuoy} title={request.subject} description={CATEGORY_LABELS[request.category]} back={{ href: "/platform/support", label: "Support" }} action={<StatusBadge {...SUPPORT_STATUS[request.status]} />} />
      <p>From <Link className="link" href={`/platform/clinics/${request.clinic_id}`}>{request.clinic}</Link></p>
      <MessageThread messages={request.messages} timezone={DEFAULT_TIMEZONE} />
      <Card title="Answer" className="max-w-2xl"><SupportReplyForm requestId={request.id} /></Card>
    </>
  );
}
