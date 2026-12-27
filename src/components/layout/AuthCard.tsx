import type { ReactElement, ReactNode } from "react";

interface AuthCardProps {
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
}

export function AuthCard({ title, description, children, footer }: AuthCardProps): ReactElement {
  return (
    <>
      <section className="rounded-xl border border-line bg-surface p-6">
        <h1 className="text-lg font-semibold">{title}</h1>
        {description ? <p className="mt-1 text-muted">{description}</p> : null}
        <div className="mt-5">{children}</div>
      </section>
      {footer ? <p className="text-center text-muted">{footer}</p> : null}
    </>
  );
}
