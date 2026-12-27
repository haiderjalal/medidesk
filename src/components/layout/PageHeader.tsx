import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactElement, ReactNode } from "react";

import type { IconComponent } from "@/config/specialties";

interface PageHeaderProps {
  title: string;
  description?: string;
  icon?: IconComponent;
  back?: { href: string; label: string };
  action?: ReactNode;
}

export function PageHeader({ title, description, icon: Icon, back, action }: PageHeaderProps): ReactElement {
  return (
    <div className="space-y-3">
      {back ? <Link className="inline-flex items-center gap-1.5 rounded-lg py-1 font-semibold text-primary hover:text-secondary" href={back.href}><ArrowLeft aria-hidden="true" size={16} />{back.label}</Link> : null}
      <div className="flex flex-wrap items-center gap-4">
        {Icon ? <span aria-hidden="true" className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-hero text-white shadow-card"><Icon size={24} strokeWidth={1.75} /></span> : null}
        <div className="min-w-0 flex-1 basis-48">
          <h1 className="text-2xl font-extrabold tracking-tight break-words">{title}</h1>
          {description ? <p className="mt-0.5 break-words text-muted">{description}</p> : null}
        </div>
        {action}
      </div>
    </div>
  );
}
