export interface PlanLimits {
  max_doctors?: number;
  max_staff?: number;
}

export type BillingInterval = "trial" | "month" | "year";

export const INTERVAL_LABELS: Record<Exclude<BillingInterval, "trial">, string> = { month: "a month", year: "a year" };

const count = (value: number | undefined, one: string, many: string) => (value === undefined ? `any number of ${many}` : `${value} ${value === 1 ? one : many}`);

export function describeLimits({ max_doctors, max_staff }: PlanLimits): string {
  return `${count(max_staff, "person", "people")} in the team, ${count(max_doctors, "doctor", "doctors")}`;
}

/** The same day one month or year on, or the last day of a shorter month. */
export function addInterval(day: string, interval: Exclude<BillingInterval, "trial">): string {
  const [year, month, date] = day.split("-").map(Number) as [number, number, number];
  const months = interval === "year" ? 12 : 1;
  const lastDay = new Date(Date.UTC(year, month - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 + months, Math.min(date, lastDay))).toISOString().slice(0, 10);
}
