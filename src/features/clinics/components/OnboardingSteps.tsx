import { Check } from "lucide-react";
import type { ReactElement } from "react";

import { cn } from "@/lib/utils";

const STEPS = ["Create your account", "Add your clinic", "Finish on your dashboard"];
const CURRENT = 1;

export function OnboardingSteps(): ReactElement {
  return (
    <ol aria-label="Setup progress" className="grid grid-cols-3 gap-2">
      {STEPS.map((step, index) => (
        <li key={step} aria-current={index === CURRENT ? "step" : undefined} className="space-y-2">
          <span aria-hidden="true" className={cn("block h-1.5 rounded-full", index < CURRENT ? "bg-teal" : index === CURRENT ? "bg-brand" : "bg-line")} />
          <span className={cn("flex items-start gap-1 text-xs", index === CURRENT ? "font-semibold" : "text-muted")}>
            {index < CURRENT ? <Check aria-hidden="true" size={14} className="mt-px shrink-0 text-success-text" /> : null}
            {step}
            {index < CURRENT ? <span className="sr-only">, done</span> : null}
          </span>
        </li>
      ))}
    </ol>
  );
}
