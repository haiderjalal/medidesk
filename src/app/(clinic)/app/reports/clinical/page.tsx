import { ClipboardPen, Stethoscope, Syringe } from "lucide-react";
import type { Metadata } from "next";
import type { ReactElement } from "react";

import { NoAccess } from "@/components/shared/StateMessage";
import { Card } from "@/components/ui/card";
import { MoneyTable } from "@/features/billing/components/MoneyTable";
import { FigureGrid } from "@/features/reports/components/FigureGrid";
import { PeriodPicker } from "@/features/reports/components/PeriodPicker";
import { ReportHeader } from "@/features/reports/components/ReportHeader";
import { describePeriod, readPeriod } from "@/features/reports/period";
import { getClinicalReport } from "@/features/reports/repositories/report.repository";
import { requirePageClinic } from "@/lib/auth/guards";
import { getToday } from "@/lib/dates/format";
import type { SearchParams } from "@/lib/searchParams";

export const metadata: Metadata = { title: "Diagnoses and procedures" };

const BASE = "/app/reports/clinical";
const toRows = (rows: { key: string; visits: number }[]) => rows.map((row) => ({ label: row.key, cells: [String(row.visits)] }));

export default async function ClinicalReportPage({ searchParams }: { searchParams: SearchParams }): Promise<ReactElement> {
  const [clinic, query] = await Promise.all([requirePageClinic(), searchParams]);
  if (!clinic.permissions.has("reports.read") || !clinic.permissions.has("consultations.read")) return <NoAccess />;
  const period = readPeriod(query, getToday(clinic.timezone));
  const report = await getClinicalReport(clinic.id, period);
  return (
    <>
      <ReportHeader current={BASE} description={describePeriod(period)} permissions={clinic.permissions} />
      <PeriodPicker basePath={BASE} period={period} />
      <FigureGrid figures={[
        { label: "Signed visits", value: String(report.signed_visits), detail: "Notes not signed yet are left out" },
        { label: "Patients seen", value: String(report.patients), detail: "Each counted once" },
        { label: "Prescriptions", value: String(report.prescriptions), detail: "Signed and not voided" },
      ]} />
      <div className="grid items-start gap-6 *:min-w-0 lg:grid-cols-2">
        <Card title="Diagnoses" description="The 50 most common, without those ruled out." icon={ClipboardPen} accent="var(--color-lavender)"><MoneyTable heading="Diagnosis" columns={["Visits"]} rows={toRows(report.diagnoses)} /></Card>
        <Card title="Procedures" description="The 50 most common." icon={Syringe} accent="var(--color-amber)"><MoneyTable heading="Procedure" columns={["Visits"]} rows={toRows(report.procedures)} /></Card>
        <Card title="By doctor" icon={Stethoscope} accent="var(--color-coral)"><MoneyTable heading="Doctor" columns={["Visits", "Patients"]} rows={report.by_doctor.map((row) => ({ label: row.key, cells: [String(row.visits), String(row.patients)] }))} /></Card>
      </div>
      <p className="text-muted">The same diagnosis written in two ways is counted as two.</p>
    </>
  );
}
