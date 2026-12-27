import type { ReactElement } from "react";

import { cn } from "@/lib/utils";

const TONES = {
  success: "bg-success-soft text-success-text",
  warning: "bg-warning-soft text-warning-text",
  danger: "bg-danger-soft text-danger-text",
  neutral: "bg-background text-muted",
} as const;

export type Tone = keyof typeof TONES;

export function StatusBadge({ tone, label }: { tone: Tone; label: string }): ReactElement {
  return <span className={cn("inline-flex rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap", TONES[tone])}>{label}</span>;
}
