import { TriangleAlert } from "lucide-react";
import Link from "next/link";
import type { ReactElement } from "react";

import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import type { DuplicateCandidate } from "@/features/patients/repositories/patient.repository";
import { formatPhone } from "@/lib/phone";

const REASONS = { cnic: "Same CNIC", phone: "Same phone", name: "Similar name" } as const;

interface DuplicateWarningProps {
  candidates: DuplicateCandidate[];
  isPending: boolean;
  onRegisterAnyway: () => void;
}

export function DuplicateWarning({ candidates, isPending, onRegisterAnyway }: DuplicateWarningProps): ReactElement {
  const isSameId = candidates.some(({ matched_on }) => matched_on === "cnic");
  return (
    <div role="alert" className="space-y-3 rounded-2xl border border-warning/50 bg-warning-soft p-4">
      <p className="flex items-center gap-2 font-semibold text-warning-text">
        <TriangleAlert aria-hidden="true" size={18} className="shrink-0" />
        {isSameId ? "This CNIC is already registered" : "This may be someone you already have"}
      </p>
      <ul className="divide-y divide-line rounded-xl bg-surface px-4">
        {candidates.map((candidate) => (
          <li key={candidate.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
            <div>
              <Link className="link" href={`/app/patients/${candidate.id}`}>{candidate.full_name}</Link>
              <p className="text-xs text-muted">{[candidate.patient_number, candidate.phone_e164 && formatPhone(candidate.phone_e164)].filter(Boolean).join(", ")}</p>
            </div>
            <StatusBadge tone="warning" label={REASONS[candidate.matched_on]} />
          </li>
        ))}
      </ul>
      {isSameId ? (
        <p>Open the existing record, or correct the CNIC above.</p>
      ) : (
        <Button variant="outline" disabled={isPending} onClick={onRegisterAnyway}>This is a different person, register anyway</Button>
      )}
    </div>
  );
}
