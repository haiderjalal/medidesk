import type { ReactElement } from "react";

const COLORS = ["#2878C7", "#16A085", "#9277E8", "#F07878", "#F0A33A", "#1FA7C4"];

/** The numbers are written out, so the bar itself is decoration. */
export function RoleBreakdown({ roleNames }: { roleNames: string[] }): ReactElement {
  const counts = new Map<string, number>();
  for (const name of roleNames) counts.set(name, (counts.get(name) ?? 0) + 1);
  const rows = [...counts].sort((a, b) => b[1] - a[1]).map(([name, count], index) => ({ name, count, color: COLORS[index % COLORS.length] }));
  return (
    <>
      <div aria-hidden="true" className="flex h-3 gap-0.5 overflow-hidden rounded-full">
        {rows.map(({ name, count, color }) => <span key={name} style={{ flexGrow: count, backgroundColor: color }} />)}
      </div>
      <ul className="mt-4 space-y-2.5">
        {rows.map(({ name, count, color }) => (
          <li key={name} className="flex items-center gap-2.5">
            <span aria-hidden="true" className="size-2.5 rounded-full" style={{ backgroundColor: color }} />
            <span className="flex-1">{name}</span>
            <span className="font-semibold tabular-nums">{count}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
