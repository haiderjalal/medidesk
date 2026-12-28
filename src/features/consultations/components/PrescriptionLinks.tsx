import Link from "next/link";
import type { ReactElement } from "react";

import { StatusBadge } from "@/components/shared/StatusBadge";
import type { PrescriptionSummary } from "@/features/consultations/repositories/consultation.repository";
import { PRESCRIPTION_STATUS } from "@/features/prescriptions/labels";

export function PrescriptionLinks({ prescriptions, emptyText }: { prescriptions: PrescriptionSummary[]; emptyText?: string }): ReactElement | null {
  if (prescriptions.length === 0) return emptyText ? <p className="text-muted">{emptyText}</p> : null;
  return (
    <ul className="space-y-2">
      {prescriptions.map(({ id, number, status, medicines }) => (
        <li key={id}>
          <p className="flex flex-wrap items-center gap-2"><Link className="link" href={`/app/prescriptions/${id}`}>{number ?? "Draft prescription"}</Link><StatusBadge {...PRESCRIPTION_STATUS[status]} /></p>
          {medicines.length > 0 ? <p className="mt-0.5 break-words text-muted">{medicines.join(", ")}</p> : null}
        </li>
      ))}
    </ul>
  );
}
