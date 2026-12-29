import type { ReactElement, ReactNode } from "react";

import { AccentIcon } from "@/components/ui/accent-icon";
import type { IconComponent } from "@/config/specialties";

interface AuthCardProps {
  title: string;
  description?: string;
  icon?: IconComponent;
  /** A page has one main heading, so a second card on it uses "h2". */
  heading?: "h1" | "h2";
  children?: ReactNode;
  footer?: ReactNode;
}

export function AuthCard({ title, description, icon, heading: Heading = "h1", children, footer }: AuthCardProps): ReactElement {
  return (
    <>
      <section className="animate-rise rounded-3xl border border-line bg-surface p-6 shadow-lift sm:p-8">
        {icon ? <AccentIcon icon={icon} accent="var(--color-secondary)" className="mb-4 size-12 rounded-2xl" /> : null}
        <Heading className="text-2xl font-extrabold tracking-tight">{title}</Heading>
        {description ? <p className="mt-1.5 text-muted">{description}</p> : null}
        {children ? <div className="mt-6">{children}</div> : null}
      </section>
      {footer ? <p className="text-center text-muted">{footer}</p> : null}
    </>
  );
}
