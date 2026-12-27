import Link from "next/link";
import type { CSSProperties, ReactElement } from "react";

import type { Appointment } from "@/features/appointments/repositories/appointment.repository";
import { formatDay, formatTime } from "@/lib/dates/calendar";
import { cn } from "@/lib/utils";

const SHOWN_PER_DAY = 3;

interface MonthGridProps {
  days: string[];
  month: string;
  today: string;
  timezone: string;
  appointments: ReadonlyMap<string, Appointment[]>;
  accents: ReadonlyMap<string, string>;
  getDayHref: (day: string) => string;
}

export function MonthGrid({ days, month, today, timezone, appointments, accents, getDayHref }: MonthGridProps): ReactElement {
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
      <div aria-hidden="true" className="grid grid-cols-7 border-b border-line text-center text-xs font-semibold text-muted">
        {days.slice(0, 7).map((day) => <span key={day} className="py-2.5">{formatDay(day, { weekday: "short" })}</span>)}
      </div>
      <ul className="grid grid-cols-7">
        {days.map((day) => {
          const items = (appointments.get(day) ?? []).filter(({ status }) => status !== "cancelled" && status !== "no_show");
          return (
            <li key={day} className={cn("min-h-20 border-e border-b border-line p-1 sm:min-h-28 sm:p-1.5", !day.startsWith(month) && "bg-background")}>
              <Link href={getDayHref(day)} aria-label={`${formatDay(day, { day: "numeric", month: "long" })}, ${items.length} ${items.length === 1 ? "appointment" : "appointments"}`} aria-current={day === today ? "date" : undefined} className={cn("inline-flex size-7 items-center justify-center rounded-full text-xs font-semibold hover:bg-secondary/10", day === today && "bg-brand text-white")}>{Number(day.slice(8))}</Link>
              <div className="hidden space-y-0.5 sm:block">
                {items.slice(0, SHOWN_PER_DAY).map((appointment) => (
                  <Link key={appointment.id} href={`/app/appointments/${appointment.id}`} className="accent-tile block truncate rounded px-1.5 py-0.5 text-xs" style={{ "--accent": accents.get(appointment.doctor_id) ?? "#2878C7" } as CSSProperties}>{formatTime(appointment.starts_at, timezone)} {appointment.patients?.full_name ?? "Patient"}</Link>
                ))}
                {items.length > SHOWN_PER_DAY ? <Link href={getDayHref(day)} className="block px-1.5 text-xs font-semibold text-primary hover:underline">{items.length - SHOWN_PER_DAY} more</Link> : null}
              </div>
              {items.length > 0 ? <p aria-hidden="true" className="px-1 text-xs font-semibold text-primary sm:hidden">{items.length}</p> : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
