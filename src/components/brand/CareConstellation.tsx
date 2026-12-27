import type { CSSProperties, ReactElement } from "react";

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

/** The specialties around the cross that the strands weave. Fills its parent. */
export function CareConstellation(): ReactElement {
  return (
    <div aria-hidden="true" className="relative size-full">
      {NODES.map(({ name, x, y }, index) => {
        const { icon: Icon, accent } = getSpecialtyStyle(name);
        return (
          <div key={name} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${x}%`, top: `${y}%` }}>
            <div className="node-bob rounded-2xl bg-white p-1 shadow-lift sm:p-1.5" style={{ "--accent": accent, "--float-delay": `${-index * 0.9}s` } as CSSProperties}>
              <span className="accent-tile block rounded-xl p-2 sm:p-2.5"><Icon size={24} /></span>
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
