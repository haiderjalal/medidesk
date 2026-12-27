import type { ReactElement, ReactNode } from "react";

import { cn } from "@/lib/utils";

const TONES = {
  danger: "border-danger bg-danger-soft text-danger-text",
  success: "border-success bg-success-soft text-success-text",
  warning: "border-warning bg-warning-soft text-warning-text",
} as const;

export function Notice({ tone, children }: { tone: keyof typeof TONES; children: ReactNode }): ReactElement {
  return <div role={tone === "danger" ? "alert" : "status"} className={cn("rounded-lg border px-3 py-2 text-sm", TONES[tone])}>{children}</div>;
}
