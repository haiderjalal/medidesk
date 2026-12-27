import { MapPin, UserPlus } from "lucide-react";
import Link from "next/link";
import type { ReactElement } from "react";

import { HeartbeatLine } from "@/components/brand/CareConstellation";
import { MedicalFloatingBackground } from "@/components/brand/MedicalFloatingBackground";
import { Button } from "@/components/ui/button";
import { formatToday, getGreeting } from "@/lib/dates/format";

interface DashboardWelcomeProps {
  fullName: string;
  isDoctor: boolean;
  timezone: string;
  canInvite: boolean;
  canManageClinic: boolean;
}

function getSalutation(fullName: string, isDoctor: boolean): string {
  if (!fullName) return "";
  return isDoctor && !/^dr\b/i.test(fullName) ? `, Dr. ${fullName}` : `, ${fullName}`;
}

export function DashboardWelcome({ fullName, isDoctor, timezone, canInvite, canManageClinic }: DashboardWelcomeProps): ReactElement {
  return (
    <section className="relative isolate overflow-hidden rounded-3xl bg-hero px-6 py-8 text-white shadow-lift sm:px-9 sm:py-10">
      <MedicalFloatingBackground variant="hero" colorTheme="light" />
      <HeartbeatLine className="absolute inset-x-0 bottom-0 -z-10 h-16 w-full text-white/25" />
      <p className="text-sm font-medium text-white/85">{formatToday(timezone)}</p>
      <h1 className="mt-1.5 text-2xl font-extrabold tracking-tight text-balance break-words sm:text-3xl">{getGreeting(timezone)}{getSalutation(fullName, isDoctor)}</h1>
      <p className="mt-1.5 text-base text-white/85">Here is how your clinic is set up today.</p>
      {canInvite || canManageClinic ? (
        <div className="mt-6 flex flex-wrap gap-3">
          {canInvite ? <Button asChild variant="inverse"><Link href="/app/staff#invite"><UserPlus aria-hidden="true" />Invite staff</Link></Button> : null}
          {canManageClinic ? <Button asChild variant="glass"><Link href="/app/settings/locations#add"><MapPin aria-hidden="true" />Add a location</Link></Button> : null}
        </div>
      ) : null}
    </section>
  );
}
