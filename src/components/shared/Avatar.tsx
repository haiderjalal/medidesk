import type { CSSProperties, ReactElement } from "react";

import { cn } from "@/lib/utils";

const ACCENTS = ["#2878C7", "#16A085", "#9277E8", "#F07878", "#F0A33A", "#1FA7C4"];

function getInitials(name: string): string {
  const words = name.replace(/@.*/, "").split(/[\s._-]+/).filter((word) => word && !/^dr$/i.test(word));
  return ((words[0]?.[0] ?? "?") + (words.length > 1 ? (words.at(-1)?.[0] ?? "") : "")).toUpperCase();
}

/** Decorative: always place the name next to it. */
export function Avatar({ name, className }: { name: string; className?: string }): ReactElement {
  const hash = [...name].reduce((sum, letter) => sum + letter.charCodeAt(0), 0);
  return (
    <span
      aria-hidden="true"
      className={cn("accent-tile inline-flex size-10 shrink-0 items-center justify-center rounded-full text-xs font-bold", className)}
      style={{ "--accent": ACCENTS[hash % ACCENTS.length] } as CSSProperties}
    >
      {getInitials(name)}
    </span>
  );
}
