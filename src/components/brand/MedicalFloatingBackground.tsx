import {
  Activity, Brain, BriefcaseMedical, CalendarDays, ClipboardPlus, Cross, Dna, Eye, HeartPulse, Hospital, Microscope, Pill, Stethoscope, Syringe, UserRound,
} from "lucide-react";
import type { CSSProperties, ReactElement } from "react";

import { ToothIcon } from "@/components/brand/ToothIcon";
import type { IconComponent } from "@/config/specialties";
import { cn } from "@/lib/utils";

type Variant = "hero" | "auth" | "dashboard" | "onboarding" | "empty-state";

interface MedicalFloatingBackgroundProps {
  variant: Variant;
  /** Number of icons, at most 16. Phones show fewer. */
  density?: number;
  opacity?: number;
  /** 2 is twice as fast. */
  speed?: number;
  /** "light" is for dark gradients. */
  colorTheme?: "brand" | "light";
  enabled?: boolean;
  className?: string;
}

const DEFAULTS: Record<Variant, { density: number; opacity: number; speed: number; scale: number }> = {
  hero: { density: 12, opacity: 0.2, speed: 1, scale: 1 },
  auth: { density: 14, opacity: 0.16, speed: 1, scale: 1.1 },
  dashboard: { density: 10, opacity: 0.07, speed: 0.6, scale: 1 },
  onboarding: { density: 12, opacity: 0.14, speed: 0.8, scale: 1 },
  "empty-state": { density: 8, opacity: 0.16, speed: 1, scale: 0.7 },
};

const PHONE_LIMIT = 6;

/** Where each variant has room, in percent, so icons never sit behind its text. */
const HAS_ROOM: Partial<Record<Variant, (x: number, y: number) => boolean>> = {
  hero: (x) => x > 45,
  auth: (x, y) => x > 62 || y < 55,
  onboarding: (x, y) => x < 10 || x > 85 || y < 10,
};

/** Fixed places rather than random ones, so server and browser render the same. Mostly near edges, away from text. */
const ICONS: { icon: IconComponent; x: number; y: number; size: number; color: string }[] = [
  { icon: Stethoscope, x: 4, y: 12, size: 60, color: "#2878C7" },
  { icon: HeartPulse, x: 88, y: 10, size: 52, color: "#F07878" },
  { icon: Pill, x: 92, y: 62, size: 40, color: "#9277E8" },
  { icon: Dna, x: 7, y: 78, size: 56, color: "#16A085" },
  { icon: Cross, x: 48, y: 4, size: 30, color: "#4F9CF9" },
  { icon: ToothIcon, x: 72, y: 84, size: 44, color: "#16A085" },
  { icon: Microscope, x: 24, y: 88, size: 48, color: "#163B65" },
  { icon: Brain, x: 74, y: 22, size: 38, color: "#9277E8" },
  { icon: Syringe, x: 2, y: 46, size: 42, color: "#F0A33A" },
  { icon: Activity, x: 28, y: 8, size: 40, color: "#DC6262" },
  { icon: Eye, x: 95, y: 36, size: 34, color: "#4F9CF9" },
  { icon: CalendarDays, x: 50, y: 92, size: 34, color: "#F0A33A" },
  { icon: Hospital, x: 90, y: 88, size: 50, color: "#163B65" },
  { icon: ClipboardPlus, x: 16, y: 32, size: 32, color: "#16A085" },
  { icon: BriefcaseMedical, x: 62, y: 10, size: 34, color: "#F07878" },
  { icon: UserRound, x: 14, y: 62, size: 32, color: "#2878C7" },
];
const PATHS = ["float-a", "float-b", "float-c"];

/** Decoration only: hidden from screen readers and never clickable. The parent must be `relative isolate`. */
export function MedicalFloatingBackground({ variant, colorTheme = "brand", enabled = true, className, ...overrides }: MedicalFloatingBackgroundProps): ReactElement | null {
  if (!enabled) return null;
  const { density, opacity, speed, scale } = { ...DEFAULTS[variant], ...overrides };
  const icons = ICONS.filter(({ x, y }) => HAS_ROOM[variant]?.(x, y) ?? true).slice(0, density);
  return (
    <div aria-hidden="true" className={cn("pointer-events-none absolute inset-0 -z-10 overflow-hidden print:hidden", className)} style={{ opacity }}>
      {icons.map(({ icon: Icon, x, y, size, color }, index) => (
        <span
          key={index}
          className={cn("medical-float absolute", index >= PHONE_LIMIT && "hidden sm:block")}
          style={
            {
              left: `${x}%`,
              top: `${y}%`,
              color: colorTheme === "light" ? "#fff" : color,
              "--float-path": PATHS[index % PATHS.length],
              "--float-duration": `${Math.round((18 + ((index * 5) % 14)) / speed)}s`,
              // Negative, so icons are already mid-path when the page appears.
              "--float-delay": `${-index * 3}s`,
            } as CSSProperties
          }
        >
          <Icon size={Math.round(size * scale)} strokeWidth={1.5} />
        </span>
      ))}
    </div>
  );
}
