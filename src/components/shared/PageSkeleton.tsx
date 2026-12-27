import type { ReactElement } from "react";

export function PageSkeleton(): ReactElement {
  return (
    <div role="status" className="animate-pulse space-y-6">
      <span className="sr-only">Loading</span>
      <div className="flex items-center gap-4">
        <div className="size-12 rounded-2xl bg-line" />
        <div className="space-y-2"><div className="h-6 w-44 rounded-lg bg-line" /><div className="h-3 w-64 rounded bg-line" /></div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((key) => <div key={key} className="h-32 rounded-2xl bg-line/80" />)}</div>
      <div className="h-64 rounded-2xl bg-line/80" />
    </div>
  );
}
