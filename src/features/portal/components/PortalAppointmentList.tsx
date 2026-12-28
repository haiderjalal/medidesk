import type { ReactElement } from "react";

import { StatusBadge } from "@/components/shared/StatusBadge";
import { STATUS_BADGES } from "@/features/appointments/status";
import type { PortalAppointment } from "@/features/portal/repositories/portal.repository";
import { formatDay, formatTime, getLocalParts } from "@/lib/dates/calendar";

interface PortalAppointmentListProps {
  appointments: PortalAppointment[];
  timezone: string;
  emptyText: string;
}

export function PortalAppointmentList({ appointments, timezone, emptyText }: PortalAppointmentListProps): ReactElement {
  if (appointments.length === 0) return <p className="text-muted">{emptyText}</p>;
  return (
    <ul className="divide-y divide-line">
      {appointments.map((appointment) => (
        <li key={appointment.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
          <div className="min-w-0">
            <p className="font-semibold">{formatDay(getLocalParts(appointment.starts_at, timezone).day)}, {formatTime(appointment.starts_at, timezone)}</p>
            <p className="break-words text-muted">{appointment.service_name}, {appointment.doctor_name}</p>
          </div>
          {appointment.status === "pending" ? <StatusBadge tone="warning" label="Waiting for the clinic" /> : <StatusBadge {...STATUS_BADGES[appointment.status]} />}
        </li>
      ))}
    </ul>
  );
}
