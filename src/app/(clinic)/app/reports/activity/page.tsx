import { CalendarDays, HandCoins, ReceiptText, Stethoscope } from "lucide-react";
import type { Metadata } from "next";
import type { ReactElement } from "react";

import { NoAccess } from "@/components/shared/StateMessage";
import { Card } from "@/components/ui/card";
import { MoneyTable } from "@/features/billing/components/MoneyTable";
import { FigureGrid } from "@/features/reports/components/FigureGrid";
import { PeriodPicker } from "@/features/reports/components/PeriodPicker";
import { ReportHeader } from "@/features/reports/components/ReportHeader";
import { describePeriod, readPeriod } from "@/features/reports/period";
import { getActivityReport } from "@/features/reports/repositories/report.repository";
import { requirePageClinic } from "@/lib/auth/guards";
import { getToday } from "@/lib/dates/format";
import { formatMoney } from "@/lib/money";
import type { SearchParams } from "@/lib/searchParams";

export const metadata: Metadata = { title: "Visits and services" };

const BASE = "/app/reports/activity";
const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export default async function ActivityReportPage({ searchParams }: { searchParams: SearchParams }): Promise<ReactElement> {
  const [clinic, query] = await Promise.all([requirePageClinic(), searchParams]);
  if (!clinic.permissions.has("reports.read")) return <NoAccess />;
  const period = readPeriod(query, getToday(clinic.timezone));
  const report = await getActivityReport(clinic.id, period);
  const share = (part: number) => (report.booked === 0 ? "None booked" : `${Math.round((part / report.booked) * 100)}% of those booked`);
  return (
    <>
      <ReportHeader current={BASE} description={describePeriod(period)} permissions={clinic.permissions} />
      <PeriodPicker basePath={BASE} period={period} />
      <FigureGrid figures={[
        { label: "Appointments", value: String(report.booked), detail: "Booked for these days" },
        { label: "Walk-ins", value: String(report.walk_ins), detail: "Without an appointment" },
        { label: "Completed", value: String(report.completed), detail: "Appointments and walk-ins" },
        { label: "Did not come", value: String(report.no_show), detail: share(report.no_show) },
        { label: "Cancelled", value: String(report.cancelled), detail: share(report.cancelled) },
        { label: "New patients", value: String(report.new_patients), detail: "Registered on these days" },
      ]} />
      <div className="grid items-start gap-6 *:min-w-0 lg:grid-cols-2">
        <Card title="By doctor" icon={Stethoscope} accent="var(--color-coral)" className="lg:col-span-2">
          <MoneyTable heading="Doctor" columns={["Booked", "Walk-ins", "Completed", "Cancelled", "Did not come"]} rows={report.by_doctor.map((row) => ({ label: row.key, cells: [row.booked, row.walk_ins, row.completed, row.cancelled, row.no_show].map(String) }))} />
        </Card>
        <Card title="Appointments by service" icon={HandCoins} accent="var(--color-teal)"><MoneyTable heading="Service" columns={["Booked", "Completed"]} rows={report.by_service.map((row) => ({ label: row.key, cells: [String(row.booked), String(row.completed)] }))} /></Card>
        <Card title="By day of the week" description="Without cancelled and missed appointments." icon={CalendarDays} accent="var(--color-electric)"><MoneyTable heading="Day" columns={["Visits"]} rows={report.by_weekday.map((row) => ({ label: WEEKDAYS[row.weekday - 1] ?? "", cells: [String(row.visits)] }))} /></Card>
        <Card title="Charged by service" description="From issued invoices, before any discount." icon={ReceiptText} accent="var(--color-lavender)"><MoneyTable heading="Service" columns={["Quantity", "Charged"]} rows={report.charged.map((row) => ({ label: row.key, cells: [String(row.quantity), formatMoney(row.total_minor)] }))} /></Card>
      </div>
    </>
  );
}
