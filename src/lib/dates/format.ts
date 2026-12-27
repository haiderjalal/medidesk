import { formatTime } from "@/lib/dates/calendar";

export function formatDate(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone }).format(new Date(iso));
}

export function formatDateTime(iso: string, timeZone: string): string {
  return `${formatDate(iso, timeZone)}, ${formatTime(iso, timeZone)}`;
}

/** For example "Sunday, 27 December 2026". */
export function formatToday(timeZone: string, now = new Date()): string {
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "full", timeZone }).format(now);
}

export function getGreeting(timeZone: string, now = new Date()): string {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone }).format(now));
  if (hour < 5 || hour >= 17) return "Good evening";
  return hour < 12 ? "Good morning" : "Good afternoon";
}

/** Whole days until a moment, never negative. */
export function getDaysLeft(iso: string, now = new Date()): number {
  return Math.max(0, Math.ceil((new Date(iso).getTime() - now.getTime()) / 86_400_000));
}

/** For a calendar date such as a birthday, which has no timezone. */
export function formatCalendarDate(date: string): string {
  return formatDate(`${date}T00:00:00Z`, "UTC");
}

/** Today's date in a timezone, as YYYY-MM-DD. */
export function getToday(timeZone: string, now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** For example "34 years", "5 months" or "about 60 years". */
export function formatAge(birthDate: string, isEstimated: boolean, today: string): string {
  const [birthYear, birthMonth, birthDay] = birthDate.split("-").map(Number) as [number, number, number];
  const [year, month, day] = today.split("-").map(Number) as [number, number, number];
  const months = Math.max(0, (year - birthYear) * 12 + month - birthMonth - (day < birthDay ? 1 : 0));
  const [count, unit] = months < 24 ? [months, "month"] : [Math.floor(months / 12), "year"];
  return `${isEstimated ? "about " : ""}${count} ${unit}${count === 1 ? "" : "s"}`;
}
