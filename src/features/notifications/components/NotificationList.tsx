import Link from "next/link";
import type { ReactElement } from "react";

import { StatusBadge, type Tone } from "@/components/shared/StatusBadge";
import type { AppointmentNotification } from "@/features/notifications/repositories/notification.repository";
import { formatDateTime } from "@/lib/dates/format";

const LABELS = { confirmed: "Confirmation", moved: "New time", cancelled: "Cancellation", reminder: "Reminder" } as const;

function getState({ sent_at: sentAt, failed_at: failedAt, error_code: errorCode }: AppointmentNotification): { label: string; tone: Tone } {
  if (sentAt) return { label: "Sent", tone: "success" };
  if (failedAt) return errorCode === "outdated" ? { label: "Not needed any more", tone: "neutral" } : { label: "Could not be sent", tone: "danger" };
  return { label: errorCode ? "Will try again" : "Waiting", tone: "warning" };
}

interface NotificationListProps {
  notifications: AppointmentNotification[];
  timezone: string;
  linkToAppointment?: boolean;
}

export function NotificationList({ notifications, timezone, linkToAppointment = false }: NotificationListProps): ReactElement {
  return (
    <ul className="divide-y divide-line">
      {notifications.map((notification) => (
        <li key={notification.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
          <div className="min-w-0">
            <p className="font-medium">{linkToAppointment ? <Link className="link" href={`/app/appointments/${notification.appointment_id}`}>{LABELS[notification.kind]}</Link> : LABELS[notification.kind]} for {formatDateTime(notification.starts_at, timezone)}</p>
            <p className="text-xs text-muted">{formatDateTime(notification.sent_at ?? notification.failed_at ?? notification.created_at, timezone)}</p>
          </div>
          <StatusBadge {...getState(notification)} />
        </li>
      ))}
    </ul>
  );
}
