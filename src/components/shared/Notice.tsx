import { CircleAlert, CircleCheck, TriangleAlert } from "lucide-react";
import type { ReactElement, ReactNode } from "react";

import { cn } from "@/lib/utils";

const TONES = {
  danger: { icon: CircleAlert, className: "border-danger/50 bg-danger-soft text-danger-text" },
  success: { icon: CircleCheck, className: "border-success/50 bg-success-soft text-success-text" },
  warning: { icon: TriangleAlert, className: "border-warning/60 bg-warning-soft text-warning-text" },
} as const;

export function Notice({ tone, children }: { tone: keyof typeof TONES; children: ReactNode }): ReactElement {
  const { icon: Icon, className } = TONES[tone];
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={cn("flex animate-fade gap-2.5 rounded-xl border px-3.5 py-3 text-sm", className)}>
      <Icon aria-hidden="true" className="mt-px size-4.5 shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
