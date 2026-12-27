import type { ReactElement, ReactNode } from "react";

import { AccentIcon } from "@/components/ui/accent-icon";
import type { IconComponent } from "@/config/specialties";
import { cn } from "@/lib/utils";

interface CardProps {
  id?: string;
  title?: string;
  description?: string;
  icon?: IconComponent;
  accent?: string;
  /** Shown at the end of the heading row. */
  action?: ReactNode;
  className?: string;
  children?: ReactNode;
}

export function Card({ id, title, description, icon, accent = "var(--color-secondary)", action, className, children }: CardProps): ReactElement {
  const hasHeading = Boolean(title || description);
  return (
    <section id={id} className={cn("scroll-mt-24 rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6", className)}>
      {hasHeading ? (
        <div className="flex items-start gap-3.5">
          {icon ? <AccentIcon icon={icon} accent={accent} /> : null}
          <div className="min-w-0 flex-1">
            {title ? <h2 className="text-base font-bold">{title}</h2> : null}
            {description ? <p className="mt-0.5 text-muted">{description}</p> : null}
          </div>
          {action}
        </div>
      ) : null}
      {children ? <div className={hasHeading ? "mt-5" : undefined}>{children}</div> : null}
    </section>
  );
}
