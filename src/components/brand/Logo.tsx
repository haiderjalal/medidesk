import { useId, type ReactElement } from "react";

import { cn } from "@/lib/utils";

/** A medical cross made of connected nodes. Keep in step with src/app/icon.svg. */
export function LogoMark({ className }: { className?: string }): ReactElement {
  // Unique, because a gradient inside a hidden copy of the logo would not render.
  const gradient = useId();
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true" className={cn("size-9 shrink-0", className)}>
      <defs>
        <linearGradient id={gradient} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#163B65" />
          <stop offset="0.6" stopColor="#2878C7" />
          <stop offset="1" stopColor="#16A085" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="12" fill={`url(#${gradient})`} />
      <path d="M16.5 8h7a2 2 0 0 1 2 2v4.5H30a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-4.500V30a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2v-4.500H10a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h4.500V10a2 2 0 0 1 2-2z" fill="#fff" />
      <path d="M20 12.500v15M12.500 20h15" stroke="#2878C7" strokeWidth="1.600" />
      <g fill="#163B65">
        <circle cx="20" cy="12.5" r="2" />
        <circle cx="20" cy="27.5" r="2" />
        <circle cx="12.5" cy="20" r="2" />
        <circle cx="27.5" cy="20" r="2" />
      </g>
      <circle cx="20" cy="20" r="3" fill="#16A085" />
    </svg>
  );
}

export function Logo({ tone = "dark", isCompact = false }: { tone?: "dark" | "light"; isCompact?: boolean }): ReactElement {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark className={tone === "light" ? "rounded-xl ring-1 ring-white/30" : undefined} />
      <span className={cn("font-heading text-xl font-extrabold tracking-tight", tone === "light" ? "text-white" : "text-primary", isCompact && "sr-only")}>
        Medi<span className={tone === "light" ? "text-mint" : "text-secondary"}>Desk</span>
      </span>
    </span>
  );
}
