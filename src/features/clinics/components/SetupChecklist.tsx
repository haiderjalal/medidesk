import { ArrowRight, Check, Rocket } from "lucide-react";
import Link from "next/link";
import type { ReactElement } from "react";

import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export interface SetupStep {
  label: string;
  href: string;
  isDone: boolean;
}

/** Disappears once everything is done. */
export function SetupChecklist({ steps }: { steps: SetupStep[] }): ReactElement | null {
  const done = steps.filter((step) => step.isDone).length;
  if (done === steps.length) return null;
  return (
    <Card title="Finish setting up" description={`${done} of ${steps.length} done`} icon={Rocket} accent="var(--color-lavender)">
      <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-line">
        <div className="h-full rounded-full bg-linear-to-r from-teal to-[#54C9B0]" style={{ width: `${(done / steps.length) * 100}%` }} />
      </div>
      <ul className="mt-4 space-y-1">
        {steps.map(({ label, href, isDone }) => (
          <li key={href}>
            <Link href={href} className="group -mx-2 flex min-h-11 items-center gap-3 rounded-xl px-2 transition-colors hover:bg-secondary/8">
              <span aria-hidden="true" className={cn("flex size-6 shrink-0 items-center justify-center rounded-full", isDone ? "bg-success-text text-white" : "border-2 border-control/60")}>{isDone ? <Check size={14} strokeWidth={3} /> : null}</span>
              <span className={cn("flex-1", isDone ? "text-muted" : "font-medium")}>{label}{isDone ? <span className="sr-only">, done</span> : null}</span>
              {isDone ? null : <ArrowRight aria-hidden="true" size={16} className="text-secondary transition-transform group-hover:translate-x-1" />}
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
