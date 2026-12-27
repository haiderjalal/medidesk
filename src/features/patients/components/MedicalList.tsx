import type { ReactElement } from "react";

import { StatusBadge, type Tone } from "@/components/shared/StatusBadge";
import { Disclosure } from "@/components/ui/disclosure";
import { MedicalEntryActions } from "@/features/patients/components/MedicalEntryActions";
import type { MedicalKind } from "@/features/patients/schemas/patientSchemas";

export interface MedicalItem {
  id: string;
  title: string;
  detail: string;
  recorded: string;
  status: "active" | "resolved" | "stopped" | "entered_in_error";
  badge?: { label: string; tone: Tone };
}

const PAST_LABELS = { resolved: "Resolved", stopped: "Stopped", entered_in_error: "Recorded by mistake" } as const;

interface MedicalListProps {
  clinicId: string;
  patientId: string;
  kind: MedicalKind;
  items: MedicalItem[];
  emptyText: string;
  canEdit: boolean;
}

export function MedicalList({ clinicId, patientId, kind, items, emptyText, canEdit }: MedicalListProps): ReactElement {
  const active = items.filter(({ status }) => status === "active");
  const past = items.filter(({ status }) => status !== "active");
  return (
    <div className="space-y-3">
      {active.length === 0 ? <p className="text-muted">{emptyText}</p> : (
        <ul className="divide-y divide-line">
          {active.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 font-semibold break-words">{item.title}{item.badge ? <StatusBadge {...item.badge} /> : null}</p>
                {item.detail ? <p className="break-words">{item.detail}</p> : null}
                <p className="text-xs text-muted">{item.recorded}</p>
              </div>
              {canEdit ? <MedicalEntryActions clinicId={clinicId} patientId={patientId} kind={kind} entryId={item.id} name={item.title} /> : null}
            </li>
          ))}
        </ul>
      )}
      {past.length > 0 ? (
        <Disclosure label={`Past and corrected (${past.length})`}>
          <ul className="divide-y divide-line">
            {past.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className={item.status === "entered_in_error" ? "text-muted line-through" : "font-medium"}>{item.title}</p>
                  <p className="text-xs text-muted">{[item.detail, item.recorded].filter(Boolean).join(". ")}</p>
                </div>
                {item.status === "active" ? null : <StatusBadge tone="neutral" label={PAST_LABELS[item.status]} />}
              </li>
            ))}
          </ul>
        </Disclosure>
      ) : null}
    </div>
  );
}
