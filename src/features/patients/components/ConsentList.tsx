import type { ReactElement } from "react";

import { StatusBadge } from "@/components/shared/StatusBadge";
import { CONSENT_LABELS, CONSENT_METHODS } from "@/features/patients/labels";
import type { PatientConsent } from "@/features/patients/repositories/patient.repository";
import { formatDateTime } from "@/lib/dates/format";

interface ConsentListProps {
  consents: PatientConsent[];
  names: ReadonlyMap<string, string>;
  timezone: string;
}

export function ConsentList({ consents, names, timezone }: ConsentListProps): ReactElement {
  if (consents.length === 0) return <p className="text-muted">Nothing recorded here.</p>;
  return (
    <ul className="divide-y divide-line">
      {consents.map((consent) => (
        <li key={consent.id} className="py-3">
          <p className="flex flex-wrap items-center gap-2 font-medium">{CONSENT_LABELS[consent.type]}<StatusBadge tone={consent.given ? "success" : "warning"} label={consent.given ? "Given" : "Refused or withdrawn"} /></p>
          <p className="text-xs text-muted">{CONSENT_METHODS[consent.method]}, {consent.version}. {names.get(consent.recorded_by) ?? "Former member"}, {formatDateTime(consent.created_at, timezone)}</p>
        </li>
      ))}
    </ul>
  );
}
