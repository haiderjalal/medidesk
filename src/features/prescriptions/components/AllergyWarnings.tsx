import type { ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { SEVERITY_LABELS } from "@/features/patients/labels";
import type { AllergyWarning } from "@/features/prescriptions/repositories/prescription.repository";

export function AllergyWarnings({ warnings }: { warnings: AllergyWarning[] }): ReactElement | null {
  if (warnings.length === 0) return null;
  return (
    <Notice tone="danger">
      <p className="font-semibold">Possible allergy</p>
      <ul className="mt-1 space-y-1">
        {warnings.map(({ medicine, substance, severity, reaction }) => (
          <li key={`${medicine}-${substance}`} className="break-words">{medicine} matches the recorded allergy “{substance}” ({[SEVERITY_LABELS[severity], reaction].filter(Boolean).join(", ")}).</li>
        ))}
      </ul>
    </Notice>
  );
}
