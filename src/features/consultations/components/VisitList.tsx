import Link from "next/link";
import type { ReactElement } from "react";

import { StatusBadge } from "@/components/shared/StatusBadge";
import { PrescriptionLinks } from "@/features/consultations/components/PrescriptionLinks";
import { CONSULTATION_STATUS } from "@/features/consultations/note";
import type { PatientVisit } from "@/features/consultations/repositories/consultation.repository";
import { formatDate } from "@/lib/dates/format";

interface VisitListProps {
  visits: PatientVisit[];
  names: ReadonlyMap<string, string>;
  timezone: string;
}

export function VisitList({ visits, names, timezone }: VisitListProps): ReactElement {
  if (visits.length === 0) return <p className="text-muted">No consultations recorded here.</p>;
  return (
    <ol className="divide-y divide-line">
      {visits.map((visit) => (
        <li key={visit.id} className="space-y-1.5 py-4 first:pt-0 last:pb-0">
          <p className="flex flex-wrap items-center gap-2">
            <Link className="link font-semibold" href={`/app/consultations/${visit.id}`}>{formatDate(visit.started_at, timezone)}</Link>
            <span className="text-muted">{names.get(visit.doctor_id) ?? "Former doctor"}</span>
            {visit.status === "open" ? <StatusBadge {...CONSULTATION_STATUS.open} /> : null}
            {visit.version && visit.version > 1 ? <StatusBadge tone="neutral" label="Corrected" /> : null}
          </p>
          {visit.chief_complaint ? <p dir="auto" className="break-words">{visit.chief_complaint}</p> : null}
          {visit.diagnoses.length > 0 ? <p dir="auto" className="font-medium break-words">{visit.diagnoses.map(({ description, status }) => (status === "confirmed" ? description : `${description} (${status === "ruled_out" ? "ruled out" : "provisional"})`)).join(", ")}</p> : null}
          <PrescriptionLinks prescriptions={visit.prescriptions} />
        </li>
      ))}
    </ol>
  );
}
