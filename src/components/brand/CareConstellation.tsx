import type { CSSProperties, ReactElement } from "react";

import { LogoMark } from "@/components/brand/Logo";
import { getSpecialtyStyle } from "@/config/specialties";

const NODES = [
  { name: "Cardiology", x: 50, y: 9 },
  { name: "Neurology", x: 83, y: 22 },
  { name: "Dentistry", x: 92, y: 55 },
  { name: "Pediatrics", x: 72, y: 87 },
  { name: "Orthopedics", x: 28, y: 87 },
  { name: "Ophthalmology", x: 8, y: 55 },
  { name: "Dermatology", x: 17, y: 22 },
];

/** The brand illustration: every specialty connected to one desk. */
export function CareConstellation(): ReactElement {
  return (
    <div aria-hidden="true" className="relative mx-auto aspect-square w-full max-w-88">
      <svg viewBox="0 0 100 100" className="absolute inset-0 size-full" fill="none" stroke="#fff">
        <circle cx="50" cy="50" r="41" strokeOpacity="0.18" strokeWidth="0.4" />
        <circle cx="50" cy="50" r="26" strokeOpacity="0.25" strokeWidth="0.4" strokeDasharray="1.500 2" />
        {NODES.map(({ name, x, y }) => <line key={name} x1="50" y1="50" x2={x} y2={y} strokeOpacity="0.35" strokeWidth="0.4" />)}
      </svg>
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-[2rem] bg-white/15 p-4 ring-1 ring-white/30">
        <LogoMark className="size-20" />
      </div>
      {NODES.map(({ name, x, y }, index) => {
        const { icon: Icon, accent } = getSpecialtyStyle(name);
        return (
          <div key={name} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${x}%`, top: `${y}%` }}>
            <div className="node-bob rounded-2xl bg-white p-1.5 shadow-lift" style={{ "--accent": accent, "--float-delay": `${-index * 0.9}s` } as CSSProperties}>
              <span className="accent-tile block rounded-xl p-2.5"><Icon size={24} /></span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function HeartbeatLine({ className }: { className?: string }): ReactElement {
  return (
    <svg viewBox="0 0 600 60" preserveAspectRatio="none" aria-hidden="true" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
      <path className="heartbeat-line" pathLength={1000} vectorEffect="non-scaling-stroke" d="M0 32h150l10-10 10 10h14l8 10 14-38 14 50 10-22h20l12-12 14 12h110l10-10 10 10h14l8 10 14-38 14 50 10-22h144" />
    </svg>
  );
}
