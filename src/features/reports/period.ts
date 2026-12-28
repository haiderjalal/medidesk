import { addDays, addMonths, formatDay, isCalendarDay } from "@/lib/dates/calendar";
import { firstValue } from "@/lib/searchParams";

const MAX_DAYS = 366;
const LONG_DAY: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "long", year: "numeric" };

export interface Period {
  from: string;
  to: string;
}

export interface ChosenPeriod extends Period {
  today: string;
  /** Something was asked for that cannot be shown, so this is today instead. */
  isRejected: boolean;
}

export function readPeriod(query: Record<string, string | string[] | undefined>, today: string): ChosenPeriod {
  const from = firstValue(query.from);
  const to = firstValue(query.to);
  if (isCalendarDay(from) && isCalendarDay(to) && from <= to && to <= addDays(from, MAX_DAYS)) return { from, to, today, isRejected: false };
  return { from: today, to: today, today, isRejected: Boolean(from || to) };
}

export function listPresets(today: string): (Period & { label: string })[] {
  const yesterday = addDays(today, -1);
  return [
    { label: "Today", from: today, to: today },
    { label: "Yesterday", from: yesterday, to: yesterday },
    { label: "Last 7 days", from: addDays(today, -6), to: today },
    { label: "This month", from: addMonths(today, 0), to: today },
    { label: "Last month", from: addMonths(today, -1), to: addDays(addMonths(today, 0), -1) },
  ];
}

export const describePeriod = ({ from, to }: Period): string => (from === to ? formatDay(from, LONG_DAY) : `${formatDay(from, LONG_DAY)} to ${formatDay(to, LONG_DAY)}`);
