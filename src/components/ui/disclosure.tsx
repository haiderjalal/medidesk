import { ChevronDown } from "lucide-react";
import type { ReactElement, ReactNode } from "react";

export function Disclosure({ label, children }: { label: string; children: ReactNode }): ReactElement {
  return (
    <details className="group">
      <summary className="inline-flex min-h-10 cursor-pointer list-none items-center gap-1.5 rounded-lg font-semibold text-primary hover:text-secondary [&::-webkit-details-marker]:hidden">
        {label}
        <ChevronDown aria-hidden="true" className="size-4 transition-transform group-open:rotate-180" />
      </summary>
      <div className="mt-3 animate-fade">{children}</div>
    </details>
  );
}
