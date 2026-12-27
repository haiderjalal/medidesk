import { Check } from "lucide-react";
import type { ComponentProps, CSSProperties, ReactElement } from "react";

import { getSpecialtyStyle } from "@/config/specialties";

/** A checkbox drawn as a tile. The whole tile is its label. */
export function SpecialtyCard({ label, ...props }: Omit<ComponentProps<"input">, "type"> & { label: string }): ReactElement {
  const { icon: Icon, accent } = getSpecialtyStyle(label);
  return (
    <label
      style={{ "--accent": accent } as CSSProperties}
      className="flex min-h-16 cursor-pointer items-center gap-3 rounded-2xl border border-control/50 bg-surface p-3 font-semibold transition duration-200 hover:-translate-y-0.5 hover:shadow-card has-checked:border-(--accent) has-checked:bg-[color-mix(in_srgb,var(--accent)_7%,white)] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-secondary has-disabled:cursor-not-allowed has-disabled:opacity-70"
    >
      <input type="checkbox" className="peer sr-only" {...props} />
      <span aria-hidden="true" className="accent-tile flex size-10 shrink-0 items-center justify-center rounded-xl"><Icon size={20} /></span>
      <span className="flex-1">{label}</span>
      <span aria-hidden="true" className="flex size-6 items-center justify-center rounded-full border-2 border-control/50 text-transparent peer-checked:border-success-text peer-checked:bg-success-text peer-checked:text-white"><Check size={14} strokeWidth={3} /></span>
    </label>
  );
}
