import { Banknote, CalendarDays, HandCoins, Stethoscope, Users } from "lucide-react";
import type { Metadata } from "next";
import type { ReactElement } from "react";

import { NoAccess } from "@/components/shared/StateMessage";
import { Card } from "@/components/ui/card";
import { MoneyTable } from "@/features/billing/components/MoneyTable";
import { METHOD_LABELS } from "@/features/billing/labels";
import { getCollectionReport, type CollectionReport } from "@/features/billing/repositories/billing.repository";
import { FigureGrid } from "@/features/reports/components/FigureGrid";
import { PeriodPicker } from "@/features/reports/components/PeriodPicker";
import { ReportHeader } from "@/features/reports/components/ReportHeader";
import { describePeriod, readPeriod } from "@/features/reports/period";
import { requirePageClinic } from "@/lib/auth/guards";
import { formatDay } from "@/lib/dates/calendar";
import { getToday } from "@/lib/dates/format";
import { formatMoney } from "@/lib/money";
import type { SearchParams } from "@/lib/searchParams";

export const metadata: Metadata = { title: "Reports" };

const BASE = "/app/reports";
const COLUMNS = ["Received", "Refunded", "Kept"];

const toRows = (rows: CollectionReport["by_day"], label: (key: string) => string = (key) => key) =>
  rows.map((row) => ({ label: label(row.key), cells: [row.received_minor, row.refunded_minor, row.received_minor - row.refunded_minor].map(formatMoney) }));

export default async function ReportsPage({ searchParams }: { searchParams: SearchParams }): Promise<ReactElement> {
  const [clinic, query] = await Promise.all([requirePageClinic(), searchParams]);
  if (!clinic.permissions.has("reports.read")) return <NoAccess />;
  const period = readPeriod(query, getToday(clinic.timezone));
  const report = await getCollectionReport(clinic.id, period.from, period.to);
  return (
    <>
      <ReportHeader current={BASE} description={describePeriod(period)} permissions={clinic.permissions} />
      <PeriodPicker basePath={BASE} period={period} />
      <FigureGrid figures={[
        { label: "Received", value: formatMoney(report.received_minor), detail: "All payments taken" },
        { label: "Refunded", value: formatMoney(report.refunded_minor), detail: "Given back to patients" },
        { label: "Kept", value: formatMoney(report.received_minor - report.refunded_minor), detail: "Received less refunds" },
        { label: "Invoiced", value: formatMoney(report.invoiced_minor), detail: `${report.invoice_count} ${report.invoice_count === 1 ? "invoice" : "invoices"}, without cancelled ones` },
        { label: "Discounts", value: formatMoney(report.discount_minor), detail: "Already taken off the invoices" },
        { label: "Still owed", value: formatMoney(report.outstanding_minor), detail: "By all patients, as of now" },
      ]} />
      <div className="grid items-start gap-6 *:min-w-0 lg:grid-cols-2">
        <Card title="By method" icon={Banknote} accent="var(--color-teal)"><MoneyTable heading="Method" columns={COLUMNS} rows={toRows(report.by_method, (key) => METHOD_LABELS[key as keyof typeof METHOD_LABELS])} /></Card>
        <Card title="By person" description="Who took the payment or gave the refund." icon={Users} accent="var(--color-lavender)"><MoneyTable heading="Person" columns={COLUMNS} rows={toRows(report.by_person)} /></Card>
        <Card title="By day" icon={CalendarDays} accent="var(--color-electric)"><MoneyTable heading="Day" columns={COLUMNS} rows={toRows(report.by_day, (key) => formatDay(key))} /></Card>
        <Card title="Invoiced by doctor" icon={Stethoscope} accent="var(--color-coral)"><MoneyTable heading="Doctor" columns={["Invoices", "Invoiced"]} rows={report.by_doctor.map((row) => ({ label: row.key, cells: [String(row.invoice_count), formatMoney(row.invoiced_minor)] }))} /></Card>
      </div>
      <p className="flex items-center gap-2 text-muted"><HandCoins aria-hidden="true" className="size-4 shrink-0" />Payments count on the day the money was received, not the day of the invoice.</p>
    </>
  );
}
