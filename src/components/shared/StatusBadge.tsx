import type { ReactElement } from "react";

import { cn } from "@/lib/utils";

const TONES = {
  success: "bg-success-soft text-success-text",
  warning: "bg-warning-soft text-warning-text",
  danger: "bg-danger-soft text-danger-text",
  neutral: "bg-line text-muted",
} as const;

export type Tone = keyof typeof TONES;

export function StatusBadge({ tone, label }: { tone: Tone; label: string }): ReactElement {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap", TONES[tone])}>
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      {label}
    </span>
  );
}
