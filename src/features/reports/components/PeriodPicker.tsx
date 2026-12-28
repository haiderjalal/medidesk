import Link from "next/link";
import type { ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TextField } from "@/components/ui/field";
import { listPresets, type ChosenPeriod } from "@/features/reports/period";

export function PeriodPicker({ basePath, period }: { basePath: string; period: ChosenPeriod }): ReactElement {
  return (
    <>
      <Card className="print:hidden">
        <nav aria-label="Period" className="flex flex-wrap gap-2">
          {listPresets(period.today).map((preset) => {
            const isCurrent = preset.from === period.from && preset.to === period.to;
            return <Button key={preset.label} asChild variant={isCurrent ? "primary" : "outline"}><Link href={`${basePath}?from=${preset.from}&to=${preset.to}`} aria-current={isCurrent ? "page" : undefined}>{preset.label}</Link></Button>;
          })}
        </nav>
        <form key={`${period.from}${period.to}`} action={basePath} className="mt-4 flex flex-wrap items-end gap-3">
          <TextField label="From" type="date" name="from" required defaultValue={period.from} />
          <TextField label="To" type="date" name="to" required defaultValue={period.to} />
          <Button type="submit" variant="outline">Show</Button>
        </form>
      </Card>
      {period.isRejected ? <Notice tone="warning">Choose a period of up to a year that ends on or after the day it starts. Showing today instead.</Notice> : null}
    </>
  );
}
