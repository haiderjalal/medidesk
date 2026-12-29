import type { Tone } from "@/components/shared/StatusBadge";

export const SUPPORT_CATEGORIES = ["question", "problem", "subscription", "other"] as const;
export const CATEGORY_LABELS: Record<(typeof SUPPORT_CATEGORIES)[number], string> = { question: "Question", problem: "Something is not working", subscription: "Plan or payment", other: "Something else" };

export const SUPPORT_STATUSES = ["open", "answered", "closed"] as const;
export const SUPPORT_STATUS: Record<(typeof SUPPORT_STATUSES)[number], { label: string; tone: Tone }> = {
  open: { label: "Waiting for support", tone: "warning" },
  answered: { label: "Answered", tone: "success" },
  closed: { label: "Closed", tone: "neutral" },
};

export const ACCESS_STATES = ["requested", "approved", "declined", "ended", "expired"] as const;
export const ACCESS_STATE: Record<(typeof ACCESS_STATES)[number], { label: string; tone: Tone }> = {
  requested: { label: "Waiting for an owner", tone: "warning" },
  approved: { label: "Open now", tone: "success" },
  declined: { label: "Declined", tone: "danger" },
  ended: { label: "Ended", tone: "neutral" },
  expired: { label: "Time is up", tone: "neutral" },
};

export const ACCESS_HOURS = [1, 4, 24, 72] as const;
