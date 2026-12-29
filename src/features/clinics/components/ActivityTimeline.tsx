import { Building2, CalendarClock, CalendarDays, CircleDot, FileText, HeartPulse, LifeBuoy, MapPin, ShieldCheck, Stethoscope, UserPlus, UserRound, Users } from "lucide-react";
import type { ReactElement } from "react";

import { AccentIcon } from "@/components/ui/accent-icon";
import type { IconComponent } from "@/config/specialties";
import { describeAuditAction } from "@/features/clinics/auditLabels";
import type { AuditEntry } from "@/features/clinics/repositories/clinic.repository";
import { formatDateTime } from "@/lib/dates/format";

/** The first matching prefix wins. */
const STYLES: [prefix: string, icon: IconComponent, accent: string][] = [
  ["clinic.specialties", Stethoscope, "#16A085"],
  ["clinic_locations", MapPin, "#F07878"],
  ["clinic", Building2, "#2878C7"],
  ["doctor_profiles", Stethoscope, "#9277E8"],
  ["invitation", UserPlus, "#F0A33A"],
  ["member", Users, "#1FA7C4"],
  ["role", ShieldCheck, "#9277E8"],
  ["appointment", CalendarDays, "#4F9CF9"],
  ["queue", CalendarDays, "#4F9CF9"],
  ["availability", CalendarClock, "#16A085"],
  ["services", Stethoscope, "#16A085"],
  ["patient_medic", HeartPulse, "#F07878"],
  ["allergies", HeartPulse, "#F07878"],
  ["patient", UserRound, "#4F9CF9"],
  ["documents", FileText, "#9277E8"],
  ["support", LifeBuoy, "#163B65"],
  ["platform", CalendarClock, "#163B65"],
];

interface ActivityTimelineProps {
  entries: AuditEntry[];
  /** Names by user id. People missing here have left, or the reader may not see them. */
  names: ReadonlyMap<string, string>;
  timezone: string;
}

export function ActivityTimeline({ entries, names, timezone }: ActivityTimelineProps): ReactElement {
  return (
    <ol>
      {entries.map((entry, index) => {
        const [, icon, accent] = STYLES.find(([prefix]) => entry.action.startsWith(prefix)) ?? ["", CircleDot, "#738197"];
        const actor = entry.action.startsWith("platform.") ? "MediDesk support" : (entry.actor_id && names.get(entry.actor_id)) || "Former or unlisted member";
        return (
          <li key={entry.id} className="relative flex gap-3.5 pb-5 last:pb-0">
            {index < entries.length - 1 ? <span aria-hidden="true" className="absolute start-5 top-10 bottom-0 w-px bg-line" /> : null}
            <AccentIcon icon={icon} accent={accent} />
            <div className="min-w-0 pt-0.5">
              <p className="font-medium break-words">{describeAuditAction(entry)}</p>
              <p className="text-xs text-muted">{actor}, <time dateTime={entry.created_at}>{formatDateTime(entry.created_at, timezone)}</time></p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
