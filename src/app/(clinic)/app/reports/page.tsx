import { Banknote, CalendarDays, ChartNoAxesColumn, HandCoins, Stethoscope, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactElement } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { Notice } from "@/components/shared/Notice";
import { NoAccess } from "@/components/shared/StateMessage";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TextField } from "@/components/ui/field";
import { MoneyTable } from "@/features/billing/components/MoneyTable";
import { METHOD_LABELS } from "@/features/billing/labels";
import { getCollectionReport, type CollectionReport } from "@/features/billing/repositories/billing.repository";
import { requirePageClinic } from "@/lib/auth/guards";
import { addDays, addMonths, formatDay, isCalendarDay } from "@/lib/dates/calendar";
import { getToday } from "@/lib/dates/format";
import { formatMoney } from "@/lib/money";
import { firstValue, type SearchParams } from "@/lib/searchParams";

export const metadata: Metadata = { title: "Reports" };

const BASE = "/app/reports";
const MAX_DAYS = 366;
const LONG_DAY: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "long", year: "numeric" };

const toRows = (rows: CollectionReport["by_day"], label: (key: string) => string = (key) => key) =>
  rows.map((row) => ({ label: label(row.key), cells: [row.received_minor, row.refunded_minor, row.received_minor - row.refunded_minor].map(formatMoney) }));

export default async function ReportsPage({ searchParams }: { searchParams: SearchParams }): Promise<ReactElement> {
  const [clinic, query] = await Promise.all([requirePageClinic(), searchParams]);
  if (!clinic.permissions.has("reports.read")) return <NoAccess />;
  const today = getToday(clinic.timezone);
  const from = firstValue(query.from);
  const to = firstValue(query.to);
  const isValid = isCalendarDay(from) && isCalendarDay(to) && from <= to && to <= addDays(from, MAX_DAYS);
  const period = isValid ? { from, to } : { from: today, to: today };
  const report = await getCollectionReport(clinic.id, period.from, period.to);
  const yesterday = addDays(today, -1);
  const presets = [
    { label: "Today", from: today, to: today },
    { label: "Yesterday", from: yesterday, to: yesterday },
    { label: "Last 7 days", from: addDays(today, -6), to: today },
    { label: "This month", from: addMonths(today, 0), to: today },
    { label: "Last month", from: addMonths(today, -1), to: addDays(addMonths(today, 0), -1) },
  ];
  const totals: [label: string, amount: number, detail: string][] = [
    ["Received", report.received_minor, "All payments taken"],
    ["Refunded", report.refunded_minor, "Given back to patients"],
    ["Kept", report.received_minor - report.refunded_minor, "Received less refunds"],
    ["Invoiced", report.invoiced_minor, `${report.invoice_count} ${report.invoice_count === 1 ? "invoice" : "invoices"}, without cancelled ones`],
    ["Discounts", report.discount_minor, "Already taken off the invoices"],
    ["Still owed", report.outstanding_minor, "By all patients, as of now"],
  ];
  const columns = ["Received", "Refunded", "Kept"];
  return (
    <>
      <PageHeader icon={ChartNoAxesColumn} title="Reports" description={period.from === period.to ? formatDay(period.from, LONG_DAY) : `${formatDay(period.from, LONG_DAY)} to ${formatDay(period.to, LONG_DAY)}`} />
      <Card>
        <nav aria-label="Period" className="flex flex-wrap gap-2">
          {presets.map((preset) => {
            const isCurrent = preset.from === period.from && preset.to === period.to;
            return <Button key={preset.label} asChild variant={isCurrent ? "primary" : "outline"}><Link href={`${BASE}?from=${preset.from}&to=${preset.to}`} aria-current={isCurrent ? "page" : undefined}>{preset.label}</Link></Button>;
          })}
        </nav>
        <form key={`${period.from}${period.to}`} action={BASE} className="mt-4 flex flex-wrap items-end gap-3">
          <TextField label="From" type="date" name="from" required defaultValue={period.from} />
          <TextField label="To" type="date" name="to" required defaultValue={period.to} />
          <Button type="submit" variant="outline">Show</Button>
        </form>
      </Card>
      {(from || to) && !isValid ? <Notice tone="warning">Choose a period of up to a year that ends on or after the day it starts. Showing today instead.</Notice> : null}
      <dl className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
        {totals.map(([label, amount, detail]) => (
          <div key={label} className="rounded-2xl border border-line bg-surface p-4 shadow-card sm:p-5">
            <dt className="font-medium text-muted">{label}</dt>
            <dd><span className="mt-1 block font-heading text-xl font-extrabold tabular-nums sm:text-2xl">{formatMoney(amount)}</span><span className="mt-1 block text-xs text-muted">{detail}</span></dd>
          </div>
        ))}
      </dl>
      <div className="grid items-start gap-6 *:min-w-0 lg:grid-cols-2">
        <Card title="By method" icon={Banknote} accent="var(--color-teal)"><MoneyTable heading="Method" columns={columns} rows={toRows(report.by_method, (key) => METHOD_LABELS[key as keyof typeof METHOD_LABELS])} /></Card>
        <Card title="By person" description="Who took the payment or gave the refund." icon={Users} accent="var(--color-lavender)"><MoneyTable heading="Person" columns={columns} rows={toRows(report.by_person)} /></Card>
        <Card title="By day" icon={CalendarDays} accent="var(--color-electric)"><MoneyTable heading="Day" columns={columns} rows={toRows(report.by_day, (key) => formatDay(key))} /></Card>
        <Card title="Invoiced by doctor" icon={Stethoscope} accent="var(--color-coral)"><MoneyTable heading="Doctor" columns={["Invoices", "Invoiced"]} rows={report.by_doctor.map((row) => ({ label: row.key, cells: [String(row.invoice_count), formatMoney(row.invoiced_minor)] }))} /></Card>
      </div>
      <p className="flex items-center gap-2 text-muted"><HandCoins aria-hidden="true" className="size-4 shrink-0" />Payments count on the day the money was received, not the day of the invoice.</p>
    </>
  );
}
