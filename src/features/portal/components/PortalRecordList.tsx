import { ClipboardPen, FileText, Pill } from "lucide-react";
import Link from "next/link";
import type { ReactElement } from "react";

import { AccentIcon } from "@/components/ui/accent-icon";
import { DOCUMENT_LABELS } from "@/features/patients/labels";
import type { PortalRecord } from "@/features/portal/repositories/portal.repository";
import { formatDate } from "@/lib/dates/format";

const KINDS = {
  consultation: { path: "visits", icon: ClipboardPen, accent: "var(--color-secondary)" },
  prescription: { path: "prescriptions", icon: Pill, accent: "var(--color-teal)" },
  document: { path: "documents", icon: FileText, accent: "var(--color-lavender)" },
} as const;

interface PortalRecordListProps {
  accountId: string;
  records: PortalRecord[];
  timezone: string;
}

export function PortalRecordList({ accountId, records, timezone }: PortalRecordListProps): ReactElement {
  if (records.length === 0) return <p className="text-muted">Nothing has been shared with you yet. Ask your clinic if you expected to see something.</p>;
  return (
    <ul className="divide-y divide-line">
      {records.map((record) => {
        const { path, icon, accent } = KINDS[record.kind];
        const href = `/portal/${accountId}/records/${path}/${record.id}`;
        const detail = record.kind === "document" ? DOCUMENT_LABELS[record.detail as keyof typeof DOCUMENT_LABELS] : record.detail;
        return (
          <li key={record.id} className="flex items-center gap-3.5 py-3">
            <AccentIcon icon={icon} accent={accent} />
            <div className="min-w-0">
              {/* Opening a record is logged, so none may be loaded in advance. */}
              {record.kind === "document"
                ? <a className="link font-semibold break-words" href={href} target="_blank" rel="noreferrer">{record.title}<span className="sr-only"> (opens in a new tab)</span></a>
                : <Link className="link font-semibold break-words" href={href} prefetch={false}>{record.kind === "prescription" ? `Prescription ${record.title}` : record.title}</Link>}
              <p className="text-xs break-words text-muted">{formatDate(record.happened_at, timezone)}, {detail}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
