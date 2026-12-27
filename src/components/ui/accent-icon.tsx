import type { CSSProperties, ReactElement } from "react";

import type { IconComponent } from "@/config/specialties";
import { cn } from "@/lib/utils";

interface AccentIconProps {
  icon: IconComponent;
  /** Any CSS colour. */
  accent: string;
  className?: string;
}

/** An icon in a soft tile of its accent colour. */
export function AccentIcon({ icon: Icon, accent, className }: AccentIconProps): ReactElement {
  return (
    <span aria-hidden="true" className={cn("accent-tile inline-flex size-10 shrink-0 items-center justify-center rounded-xl", className)} style={{ "--accent": accent } as CSSProperties}>
      <Icon size={20} />
    </span>
  );
}
