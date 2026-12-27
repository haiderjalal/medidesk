import { Check, LayoutDashboard, MapPin, ScrollText, ShieldCheck, Stethoscope, Users } from "lucide-react";
import type { ReactElement } from "react";

import { Logo } from "@/components/brand/Logo";
import { AccentIcon } from "@/components/ui/accent-icon";
import { cn } from "@/lib/utils";

const MENU = [
  { label: "Dashboard", icon: LayoutDashboard },
  { label: "Staff", icon: Users },
  { label: "Roles", icon: ShieldCheck },
  { label: "Locations", icon: MapPin },
  { label: "Specialties", icon: Stethoscope },
  { label: "Audit log", icon: ScrollText },
];
const STATS = [
  { label: "Active staff", value: 5, icon: Users, accent: "var(--color-secondary)" },
  { label: "Locations", value: 2, icon: MapPin, accent: "var(--color-coral)" },
  { label: "Specialties", value: 4, icon: Stethoscope, accent: "var(--color-teal)" },
];
const STEPS = ["Add your phone, address and city", "Choose your specialties", "Invite your team"];

/** A picture of the real dashboard, with sample values. Nothing in it can be clicked. */
export function DashboardPreview(): ReactElement {
  return (
    <figure>
      <figcaption className="mb-3 text-center text-xs text-white/75">The MediDesk dashboard, shown with sample data.</figcaption>
      <div aria-hidden="true" className="grid overflow-hidden rounded-2xl bg-background text-foreground shadow-2xl ring-1 ring-white/25 sm:rounded-3xl md:grid-cols-[13rem_1fr]">
        <div className="hidden space-y-1 border-r border-line bg-surface p-4 md:block">
          <div className="mb-5"><Logo /></div>
          {MENU.map(({ label, icon: Icon }, index) => (
            <p key={label} className={cn("flex items-center gap-3 rounded-xl px-3 py-2 font-medium", index === 0 && "bg-brand text-white")}><Icon size={16} />{label}</p>
          ))}
        </div>
        <div className="space-y-3 p-3 sm:space-y-4 sm:p-5">
          <div className="rounded-2xl bg-hero p-4 text-white sm:p-6">
            <p className="text-xs text-white/85">Sample Family Clinic</p>
            <p className="mt-1 font-heading text-lg font-extrabold sm:text-2xl">Good morning, Doctor</p>
            <p className="mt-1 text-white/85">Here is how your clinic is set up today.</p>
          </div>
          <div className="grid grid-cols-3 gap-2 sm:gap-4">
            {STATS.map(({ label, value, icon, accent }) => (
              <div key={label} className="rounded-xl border border-line bg-surface p-3 sm:rounded-2xl sm:p-4">
                <AccentIcon icon={icon} accent={accent} className="size-8 sm:size-10" />
                <p className="mt-2 font-heading text-2xl font-extrabold">{value}</p>
                <p className="text-xs text-muted">{label}</p>
              </div>
            ))}
          </div>
          <div className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
            <p className="font-heading font-bold">Finish setting up</p>
            <div className="mt-3 h-1.5 rounded-full bg-line"><div className="h-full w-2/3 rounded-full bg-teal" /></div>
            {STEPS.map((step, index) => (
              <p key={step} className="mt-3 flex items-center gap-3">
                <span className={cn("grid size-5 place-items-center rounded-full border", index === 0 ? "border-control" : "border-success-text bg-success-text text-white")}>{index === 0 ? null : <Check size={12} />}</span>
                {step}
              </p>
            ))}
          </div>
        </div>
      </div>
    </figure>
  );
}
