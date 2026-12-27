import Link from "next/link";
import type { ReactElement } from "react";

import { StatusBadge } from "@/components/shared/StatusBadge";
import type { Appointment } from "@/features/appointments/repositories/appointment.repository";
import { STATUS_BADGES } from "@/features/appointments/status";
import { formatDay, formatTime, getLocalParts } from "@/lib/dates/calendar";

interface AppointmentRowProps {
  appointment: Appointment;
  doctorName: string;
  timezone: string;
  /** Lists of one patient show the date instead of the name. */
  showDate?: boolean;
}

export function AppointmentRow({ appointment, doctorName, timezone, showDate = false }: AppointmentRowProps): ReactElement {
  const details = [appointment.services?.name, doctorName].filter(Boolean).join(" · ");
  return (
    <Link href={`/app/appointments/${appointment.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl px-2 py-3 transition-colors hover:bg-secondary/5">
      <span className="w-20 shrink-0 font-semibold tabular-nums">{formatTime(appointment.starts_at, timezone)}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold text-primary">{showDate ? formatDay(getLocalParts(appointment.starts_at, timezone).day, { weekday: "short", day: "numeric", month: "short", year: "numeric" }) : (appointment.patients?.full_name ?? "Patient")}</span>
        <span className="block truncate text-xs text-muted">{details}</span>
      </span>
      <StatusBadge {...STATUS_BADGES[appointment.status]} />
    </Link>
  );
}
