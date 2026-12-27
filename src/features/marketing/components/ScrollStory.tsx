"use client";

import { useEffect, useRef, type ReactElement, type ReactNode } from "react";

import { CareConstellation } from "@/components/brand/CareConstellation";
import { animateStrands } from "@/components/brand/strands/animate";
import { getScene, getTextOpacity, STORY_SCREENS } from "@/components/brand/strands/shapes";
import { cn } from "@/lib/utils";

const TEXT_TRAVEL_PX = 70;
const SPECIALTIES_SCENE = 2;
const DASHBOARD_SCENE = 4;
const DASHBOARD_TILT_DEGREES = 40;

/** Phones: text under the picture. Wider screens: wherever that scene is empty. */
const POSITIONS = [
  "bottom-[7%] lg:top-1/2 lg:bottom-auto lg:max-w-[44%] lg:-translate-y-1/2",
  "bottom-[7%] lg:bottom-[9%] lg:max-w-xl",
  "bottom-[7%] lg:top-1/2 lg:bottom-auto lg:max-w-[38%] lg:-translate-y-1/2",
  "bottom-[7%] lg:top-1/2 lg:bottom-auto lg:max-w-[36%] lg:-translate-y-1/2",
  "top-20 text-center lg:top-[11%] lg:inset-x-0 lg:mx-auto lg:max-w-3xl",
];

interface ScrollStoryProps {
  /** The text of the five scenes, in order. */
  scenes: readonly [ReactNode, ReactNode, ReactNode, ReactNode, ReactNode];
  dashboard: ReactNode;
}

/** A fixed stage inside a tall section: scrolling plays the strands and brings in each scene's text. */
export function ScrollStory({ scenes, dashboard }: ScrollStoryProps): ReactElement {
  const trackRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textRefs = useRef<(HTMLDivElement | null)[]>([]);
  const nodesRef = useRef<HTMLDivElement>(null);
  const dashboardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const track = trackRef.current;
    const canvas = canvasRef.current;
    if (!track || !canvas) return;

    const getScreens = (): number => Math.min(STORY_SCREENS, Math.max(0, -track.getBoundingClientRect().top / Math.max(1, canvas.clientHeight)));
    const showScene = (scene: number): void => {
      textRefs.current.forEach((element, index) => {
        if (!element) return;
        const opacity = getTextOpacity(scene, index);
        element.style.opacity = String(opacity);
        element.style.transform = `translateY(${(index - scene) * TEXT_TRAVEL_PX}px)`;
        // Faded links must not be reachable by keyboard. The text stays available to screen readers.
        for (const link of element.querySelectorAll("a")) link.style.visibility = opacity === 0 ? "hidden" : "";
      });
      if (nodesRef.current) {
        const opacity = getTextOpacity(scene, SPECIALTIES_SCENE);
        nodesRef.current.style.opacity = String(opacity);
        nodesRef.current.style.transform = `scale(${0.8 + 0.2 * opacity})`;
      }
      if (dashboardRef.current) {
        const hidden = 1 - Math.min(1, Math.max(0, (scene - (DASHBOARD_SCENE - 0.75)) / 0.75));
        dashboardRef.current.style.opacity = String(1 - hidden ** 3);
        dashboardRef.current.style.transform = `perspective(1400px) translateY(${hidden * 70}%) rotateX(${hidden * DASHBOARD_TILT_DEGREES}deg)`;
      }
    };
    return animateStrands({ canvas, getTarget: getScreens, toScene: getScene, onScene: showScene });
  }, []);

  return (
    <div ref={trackRef} className="relative" style={{ height: `${(STORY_SCREENS + 1) * 100}svh` }}>
      <div className="sticky top-0 isolate h-svh overflow-hidden [container-type:size]">
        <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 -z-10 size-full" />
        <div className="absolute top-[33%] left-1/2 size-[88cqmin] -translate-x-1/2 -translate-y-1/2 lg:top-[52%] lg:left-[70%]">
          <div ref={nodesRef} className="size-full opacity-0"><CareConstellation /></div>
        </div>
        {scenes.map((scene, index) => (
          <div key={index} className={cn("absolute inset-x-5 sm:inset-x-10 lg:right-auto lg:left-[6%]", POSITIONS[index])}>
            <div ref={(element) => { textRefs.current[index] = element; }} className="relative" style={{ opacity: index === 0 ? 1 : 0 }}>
              <div aria-hidden="true" className="stage-scrim absolute -inset-x-16 -inset-y-14 -z-10" />
              {scene}
            </div>
          </div>
        ))}
        <div className="absolute inset-x-5 top-[34%] mx-auto max-w-5xl sm:inset-x-10 lg:top-[36%]">
          <div ref={dashboardRef} className="origin-top opacity-0">{dashboard}</div>
        </div>
      </div>
    </div>
  );
}
