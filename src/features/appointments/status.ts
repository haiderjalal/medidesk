import type { Tone } from "@/components/shared/StatusBadge";

export const APPOINTMENT_STATUSES = ["pending", "confirmed", "checked_in", "in_progress", "completed", "cancelled", "no_show"] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

export const STATUS_BADGES: Record<AppointmentStatus, { label: string; tone: Tone }> = {
  pending: { label: "Pending", tone: "warning" },
  confirmed: { label: "Confirmed", tone: "success" },
  checked_in: { label: "Checked in", tone: "warning" },
  in_progress: { label: "With doctor", tone: "warning" },
  completed: { label: "Completed", tone: "neutral" },
  cancelled: { label: "Cancelled", tone: "danger" },
  no_show: { label: "No-show", tone: "danger" },
};

export const QUEUE_BADGES = {
  waiting: { label: "Waiting", tone: "warning" },
  called: { label: "Called", tone: "success" },
  in_progress: { label: "With doctor", tone: "success" },
  completed: { label: "Seen", tone: "neutral" },
  left: { label: "Left", tone: "neutral" },
} as const satisfies Record<string, { label: string; tone: Tone }>;
export type QueueStatus = keyof typeof QUEUE_BADGES;

/** Which steps to offer. The database decides which are allowed. */
export function getNextStatuses(appointment: { status: AppointmentStatus; startsAt: string }, isToday: boolean, now = new Date()): AppointmentStatus[] {
  switch (appointment.status) {
    case "pending": return ["confirmed", "cancelled"];
    case "confirmed": return [...(isToday ? (["checked_in"] as const) : []), ...(new Date(appointment.startsAt) <= now ? (["no_show"] as const) : []), "cancelled"];
    case "checked_in": return ["in_progress", "cancelled"];
    case "in_progress": return ["completed"];
    default: return [];
  }
}
