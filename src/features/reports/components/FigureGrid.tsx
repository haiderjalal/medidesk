import type { ReactElement } from "react";

export interface Figure {
  label: string;
  value: string;
  detail: string;
}

export function FigureGrid({ figures }: { figures: Figure[] }): ReactElement {
  return (
    <dl className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
      {figures.map(({ label, value, detail }) => (
        <div key={label} className="rounded-2xl border border-line bg-surface p-4 shadow-card sm:p-5">
          <dt className="font-medium text-muted">{label}</dt>
          <dd><span className="mt-1 block font-heading text-xl font-extrabold tabular-nums sm:text-2xl">{value}</span><span className="mt-1 block text-xs text-muted">{detail}</span></dd>
        </div>
      ))}
    </dl>
  );
}
