import type { ReactElement } from "react";

export function PageSkeleton(): ReactElement {
  return (
    <div role="status" className="animate-pulse space-y-4">
      <span className="sr-only">Loading</span>
      <div className="h-8 w-48 rounded-lg bg-line" />
      <div className="h-40 rounded-xl bg-line/70" />
      <div className="h-64 rounded-xl bg-line/70" />
    </div>
  );
}
