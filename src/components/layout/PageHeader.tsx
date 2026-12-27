import type { ReactElement } from "react";

export function PageHeader({ title, description }: { title: string; description?: string }): ReactElement {
  return (
    <div>
      <h1 className="text-xl font-semibold">{title}</h1>
      {description ? <p className="mt-1 text-muted">{description}</p> : null}
    </div>
  );
}
