import { HandCoins } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactElement } from "react";

import { Pagination } from "@/components/shared/Pagination";
import { NoAccess, StateMessage } from "@/components/shared/StateMessage";
import { Card } from "@/components/ui/card";
import { ReportHeader } from "@/features/reports/components/ReportHeader";
import { listUnpaidPatients } from "@/features/reports/repositories/report.repository";
import { requirePageClinic } from "@/lib/auth/guards";
import { formatDate } from "@/lib/dates/format";
import { formatMoney } from "@/lib/money";
import { parsePage, type SearchParams } from "@/lib/searchParams";

export const metadata: Metadata = { title: "Unpaid" };

const BASE = "/app/reports/unpaid";
const PAGE_SIZE = 50;

export default async function UnpaidReportPage({ searchParams }: { searchParams: SearchParams }): Promise<ReactElement> {
  const [clinic, query] = await Promise.all([requirePageClinic(), searchParams]);
  if (!clinic.permissions.has("reports.read") || !clinic.permissions.has("patients.read")) return <NoAccess />;
  const page = parsePage(query.page);
  const { patients, total, owedMinor } = await listUnpaidPatients(clinic.id, { page, pageSize: PAGE_SIZE });
  return (
    <>
      <ReportHeader current={BASE} description={total === 0 ? "As of now" : `${formatMoney(owedMinor)} owed by ${total} ${total === 1 ? "patient" : "patients"}, as of now`} permissions={clinic.permissions} />
      {patients.length === 0 ? <StateMessage icon={HandCoins} title={page > 1 ? "Nobody on this page" : "Nobody owes anything"} /> : (
        <Card>
          <ul className="divide-y divide-line">
            {patients.map((patient) => (
              <li key={patient.patient_id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <Link className="link font-semibold break-words" href={`/app/patients/${patient.patient_id}`}>{patient.patient_name}</Link>
                  <p className="text-xs text-muted">{[patient.patient_number, patient.phone, patient.oldest_unpaid ? `oldest unpaid invoice ${formatDate(patient.oldest_unpaid, clinic.timezone)}` : null].filter(Boolean).join(", ")}</p>
                </div>
                <p className="font-semibold tabular-nums">{formatMoney(patient.owed_minor)}</p>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Pagination basePath={BASE} page={page} pageSize={PAGE_SIZE} total={total} />
    </>
  );
}
