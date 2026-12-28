import { Mail, Send } from "lucide-react";
import type { Metadata } from "next";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { Notice } from "@/components/shared/Notice";
import { Pagination } from "@/components/shared/Pagination";
import { NoAccess } from "@/components/shared/StateMessage";
import { Card } from "@/components/ui/card";
import { EmailSwitch } from "@/features/notifications/components/EmailSwitch";
import { NotificationList } from "@/features/notifications/components/NotificationList";
import { getClinicSendsEmails, listNotifications } from "@/features/notifications/repositories/notification.repository";
import { requirePageClinic } from "@/lib/auth/guards";
import { getEmailSettings } from "@/lib/env";
import { parsePage, type SearchParams } from "@/lib/searchParams";

export const metadata: Metadata = { title: "Patient emails" };

const PAGE_SIZE = 25;

export default async function NotificationSettingsPage({ searchParams }: { searchParams: SearchParams }): Promise<ReactElement> {
  const clinic = await requirePageClinic();
  if (!clinic.permissions.has("clinic.settings.manage")) return <NoAccess />;
  const page = parsePage((await searchParams).page);
  const [isOn, notifications] = await Promise.all([getClinicSendsEmails(clinic.id), listNotifications(clinic.id, { page, pageSize: PAGE_SIZE })]);
  const isSetUp = getEmailSettings() !== null;
  return (
    <>
      <PageHeader icon={Mail} title="Patient emails" description="Sent when an appointment is confirmed, moved or cancelled, and the evening before it." />
      <Card title="Appointment emails" description="They name your clinic and the time, and never the patient, the doctor or the reason." icon={Mail} className="max-w-3xl">
        <div className="space-y-4">
          {isSetUp ? null : <Notice tone="warning">MediDesk cannot send emails yet, because its email service has not been connected. Nothing is sent until then.</Notice>}
          <EmailSwitch target={{ kind: "clinic", clinicId: clinic.id }} isOn={isOn} isDisabled={!clinic.isWritable || (!isSetUp && !isOn)} />
          <p className="text-muted">Only patients with an email address get them. You can turn them off for one patient on that patient&apos;s page.</p>
        </div>
      </Card>
      <Card title="Messages" icon={Send} accent="var(--color-teal)" className="max-w-3xl">
        {notifications.items.length === 0 ? <p className="text-muted">No messages yet.</p> : <NotificationList notifications={notifications.items} timezone={clinic.timezone} linkToAppointment />}
      </Card>
      <Pagination basePath="/app/settings/notifications" page={page} pageSize={PAGE_SIZE} total={notifications.total} />
    </>
  );
}
