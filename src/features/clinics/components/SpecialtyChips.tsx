import type { CSSProperties, ReactElement } from "react";

import { getSpecialtyStyle } from "@/config/specialties";

export function SpecialtyChips({ names }: { names: string[] }): ReactElement {
  return (
    <ul className="flex flex-wrap gap-2">
      {names.map((name) => {
        const { icon: Icon, accent } = getSpecialtyStyle(name);
        return (
          <li key={name} className="accent-tile inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold" style={{ "--accent": accent } as CSSProperties}>
            <Icon aria-hidden="true" size={15} />{name}
          </li>
        );
      })}
    </ul>
  );
}
