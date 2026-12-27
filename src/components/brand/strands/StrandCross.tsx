"use client";

import { useEffect, useRef, type ReactElement } from "react";

import { animateStrands } from "@/components/brand/strands/animate";

const CROSS_SCENE = 2;
const CROSS = { x: 0.5, y: 0.36, size: 0.18 };

/** The woven medical cross, without scrolling. Decorative. */
export function StrandCross({ className }: { className?: string }): ReactElement {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    return animateStrands({ canvas, getTarget: () => CROSS_SCENE, toScene: (value) => value, cross: CROSS });
  }, []);
  return <canvas ref={canvasRef} aria-hidden="true" className={className} />;
}
