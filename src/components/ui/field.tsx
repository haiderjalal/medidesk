import { useId, type ComponentProps, type ReactElement } from "react";

import { cn } from "@/lib/utils";

const CONTROL =
  "w-full min-h-10 rounded-lg border border-control bg-surface px-3 text-sm aria-invalid:border-danger-text disabled:bg-background disabled:text-muted";

interface FieldProps {
  label: string;
  hint?: string;
  error?: string;
}

function useField({ hint, error }: FieldProps) {
  const id = useId();
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return { id, control: { id, "aria-invalid": error ? true : undefined, "aria-describedby": describedBy } };
}

function FieldFrame({ id, label, hint, error, children }: FieldProps & { id: string; children: ReactElement }): ReactElement {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium">{label}</label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-sm text-danger-text">{error}</p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

export function TextField({ label, hint, error, className, ...props }: FieldProps & ComponentProps<"input">): ReactElement {
  const { id, control } = useField({ label, hint, error });
  return (
    <FieldFrame id={id} label={label} hint={hint} error={error}>
      <input className={cn(CONTROL, className)} {...props} {...control} />
    </FieldFrame>
  );
}

export function SelectField({ label, hint, error, className, ...props }: FieldProps & ComponentProps<"select">): ReactElement {
  const { id, control } = useField({ label, hint, error });
  return (
    <FieldFrame id={id} label={label} hint={hint} error={error}>
      <select className={cn(CONTROL, className)} {...props} {...control} />
    </FieldFrame>
  );
}

export function CheckboxField({ label, hint, ...props }: Omit<FieldProps, "error"> & ComponentProps<"input">): ReactElement {
  const id = useId();
  return (
    <div className="flex items-start gap-2.5">
      <input id={id} type="checkbox" className="mt-0.5 size-4 accent-primary" aria-describedby={hint ? `${id}-hint` : undefined} {...props} />
      <div>
        <label htmlFor={id} className="font-medium">{label}</label>
        {hint ? <p id={`${id}-hint`} className="text-xs text-muted">{hint}</p> : null}
      </div>
    </div>
  );
}
