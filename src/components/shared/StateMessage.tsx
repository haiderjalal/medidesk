import type { ReactElement, ReactNode } from "react";

/** Used for empty, not found and no-access states. */
export function StateMessage({ title, children }: { title: string; children?: ReactNode }): ReactElement {
  return (
    <div className="rounded-xl border border-dashed border-control bg-surface px-6 py-12 text-center">
      <p className="text-base font-semibold">{title}</p>
      {children ? <div className="mx-auto mt-2 max-w-md text-muted">{children}</div> : null}
    </div>
  );
}

export function NoAccess(): ReactElement {
  return <StateMessage title="You do not have access to this page">Ask your clinic owner if you need it.</StateMessage>;
}
