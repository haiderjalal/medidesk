import type { Tone } from "@/components/shared/StatusBadge";

export const PRESCRIPTION_STATUS = {
  draft: { label: "Draft", tone: "warning" },
  signed: { label: "Signed", tone: "success" },
  voided: { label: "Void", tone: "danger" },
} as const satisfies Record<string, { label: string; tone: Tone }>;

/** Offered while typing. Anything else can be written instead. */
export const FREQUENCIES = ["Once a day", "Twice a day", "Three times a day", "Four times a day", "Every 8 hours", "Every 12 hours", "At bedtime", "Once a week", "When needed", "One time only"];
