import { useId, type ComponentProps, type ReactElement, type ReactNode } from "react";

import { cn } from "@/lib/utils";

export const CONTROL =
  "w-full min-h-11 rounded-xl border border-control/70 bg-surface px-3.5 text-sm transition duration-200 hover:border-control focus:border-secondary focus:ring-4 focus:ring-secondary/15 focus:outline-none aria-invalid:border-danger-text aria-invalid:ring-danger/15 disabled:bg-background disabled:text-muted";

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
      <label htmlFor={id} className="block text-sm font-semibold">{label}</label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-sm text-danger-text">{error}</p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

export function TextField({ label, hint, error, className, adornment, ...props }: FieldProps & ComponentProps<"input"> & { adornment?: ReactNode }): ReactElement {
  const { id, control } = useField({ label, hint, error });
  return (
    <FieldFrame id={id} label={label} hint={hint} error={error}>
      <div className="relative">
        <input className={cn(CONTROL, adornment ? "pe-12" : undefined, className)} {...props} {...control} />
        {adornment ? <div className="absolute inset-y-0 end-1 flex items-center">{adornment}</div> : null}
      </div>
    </FieldFrame>
  );
}

export function TextAreaField({ label, hint, error, className, ...props }: FieldProps & ComponentProps<"textarea">): ReactElement {
  const { id, control } = useField({ label, hint, error });
  return (
    <FieldFrame id={id} label={label} hint={hint} error={error}>
      <textarea dir="auto" className={cn(CONTROL, "field-sizing-content min-h-24 py-2.5 leading-relaxed", className)} {...props} {...control} />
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
      <input id={id} type="checkbox" className="mt-0.5 size-4.5 shrink-0 accent-secondary" aria-describedby={hint ? `${id}-hint` : undefined} {...props} />
      <div>
        <label htmlFor={id} className="font-medium">{label}</label>
        {hint ? <p id={`${id}-hint`} className="text-xs text-muted">{hint}</p> : null}
      </div>
    </div>
  );
}
