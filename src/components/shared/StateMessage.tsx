import { Lock, Stethoscope } from "lucide-react";
import type { ReactElement, ReactNode } from "react";

import { MedicalFloatingBackground } from "@/components/brand/MedicalFloatingBackground";
import type { IconComponent } from "@/config/specialties";

interface StateMessageProps {
  title: string;
  icon?: IconComponent;
  children?: ReactNode;
}

/** Used for empty, not found and no-access states. */
export function StateMessage({ title, icon: Icon = Stethoscope, children }: StateMessageProps): ReactElement {
  return (
    <div className="relative isolate overflow-hidden rounded-3xl border border-line bg-sky px-6 py-14 text-center">
      <MedicalFloatingBackground variant="empty-state" />
      <span aria-hidden="true" className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-hero text-white shadow-lift"><Icon size={30} strokeWidth={1.75} /></span>
      <p className="mt-5 font-heading text-lg font-bold">{title}</p>
      {children ? <div className="mx-auto mt-2 max-w-md text-muted">{children}</div> : null}
    </div>
  );
}

export function NoAccess(): ReactElement {
  return <StateMessage title="You do not have access to this page" icon={Lock}>Ask your clinic owner if you need it.</StateMessage>;
}
