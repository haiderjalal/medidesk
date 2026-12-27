import Link from "next/link";
import type { CSSProperties, ReactElement } from "react";

import { layoutLanes } from "@/features/appointments/calendarLayout";
import type { Appointment } from "@/features/appointments/repositories/appointment.repository";
import { STATUS_BADGES } from "@/features/appointments/status";
import { formatTime, getLocalParts } from "@/lib/dates/calendar";
import { cn } from "@/lib/utils";

const PIXELS_PER_MINUTE = 1.2;
const DAY_MINUTES = 1440;
/** Tall enough to read a name in, even for a five-minute visit. */
const MIN_BLOCK_HEIGHT = 22;

export interface GridColumn {
  key: string;
  label: string;
  isToday?: boolean;
  appointments: Appointment[];
}

interface TimeGridProps {
  columns: GridColumn[];
  timezone: string;
  accents: ReadonlyMap<string, string>;
  names: ReadonlyMap<string, string>;
}

function toMinutes({ starts_at, ends_at }: Appointment, timezone: string): { start: number; end: number } {
  const start = getLocalParts(starts_at, timezone).minutes;
  // Anything past midnight is cut at the end of its first day.
  return { start, end: Math.min(DAY_MINUTES, start + (Date.parse(ends_at) - Date.parse(starts_at)) / 60_000) };
}

const hourLabel = (hour: number) => `${hour % 12 || 12} ${hour < 12 ? "AM" : "PM"}`;

/** Cancelled appointments and no-shows are left out: their time is free. */
export function TimeGrid({ columns, timezone, accents, names }: TimeGridProps): ReactElement {
  const timed = columns.map((column) => ({
    ...column,
    items: column.appointments.filter(({ status }) => status !== "cancelled" && status !== "no_show").map((appointment) => ({ id: appointment.id, appointment, ...toMinutes(appointment, timezone) })),
  }));
  const all = timed.flatMap(({ items }) => items);
  const firstHour = Math.min(8, ...all.map(({ start }) => Math.floor(start / 60)));
  const lastHour = Math.max(18, ...all.map(({ end }) => Math.ceil(end / 60)));
  const hours = Array.from({ length: lastHour - firstHour }, (_, index) => firstHour + index);
  const height = (lastHour - firstHour) * 60 * PIXELS_PER_MINUTE;
  const template: CSSProperties = { gridTemplateColumns: `4rem repeat(${columns.length}, minmax(8.5rem, 1fr))` };
  return (
    <div className="relative overflow-x-auto overflow-y-hidden rounded-2xl border border-line bg-surface shadow-card">
      <div className="min-w-fit">
        <div className="grid border-b border-line" style={template}>
          <span />
          {timed.map(({ key, label, isToday }) => <p key={key} className={cn("border-s border-line px-2 py-3 text-center font-semibold", isToday && "bg-secondary/8 text-primary")}>{label}{isToday ? <span className="sr-only"> (today)</span> : null}</p>)}
        </div>
        <div className="grid" style={template}>
          <div aria-hidden="true" className="relative" style={{ height }}>
            {hours.map((hour, index) => <span key={hour} className={cn("absolute end-2 text-xs text-muted", index > 0 && "-translate-y-1/2")} style={{ top: index * 60 * PIXELS_PER_MINUTE }}>{hourLabel(hour)}</span>)}
          </div>
          {timed.map(({ key, label, items }) => {
            const lanes = layoutLanes(items);
            return (
              <ul key={key} aria-label={label} className="relative border-s border-line" style={{ height, backgroundImage: "linear-gradient(to bottom, var(--color-line) 1px, transparent 1px)", backgroundSize: `100% ${60 * PIXELS_PER_MINUTE}px` }}>
                {items.map(({ appointment, start, end }) => {
                  const { lane, lanes: total } = lanes.get(appointment.id) ?? { lane: 0, lanes: 1 };
                  const blockHeight = Math.max(MIN_BLOCK_HEIGHT, (end - start) * PIXELS_PER_MINUTE);
                  // A block at the very end of the day moves up instead of sticking out.
                  const top = Math.min((start - firstHour * 60) * PIXELS_PER_MINUTE, height - blockHeight);
                  const name = appointment.patients?.full_name ?? "Patient";
                  return (
                    <li key={appointment.id} className="absolute p-px" style={{ top, height: blockHeight, insetInlineStart: `${(lane / total) * 100}%`, width: `${100 / total}%` }}>
                      <Link
                        href={`/app/appointments/${appointment.id}`}
                        className="accent-tile block h-full overflow-hidden rounded-lg border-s-4 px-1.5 text-xs leading-5 hover:brightness-95"
                        style={{ "--accent": accents.get(appointment.doctor_id) ?? "#2878C7", borderColor: "var(--accent)" } as CSSProperties}
                        title={`${formatTime(appointment.starts_at, timezone)} ${name}, ${names.get(appointment.doctor_id) ?? "Doctor"}, ${STATUS_BADGES[appointment.status].label}`}
                      >
                        <span className="block truncate font-semibold">{name}</span>
                        <span className="block truncate">{formatTime(appointment.starts_at, timezone)} · {STATUS_BADGES[appointment.status].label}</span>
                        <span className="sr-only">{names.get(appointment.doctor_id)}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            );
          })}
        </div>
      </div>
    </div>
  );
}
