export function formatDate(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone }).format(new Date(iso));
}

export function formatDateTime(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone }).format(new Date(iso));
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
