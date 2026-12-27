import { createStrandRenderer } from "@/components/brand/strands/renderer";
import type { Stage } from "@/components/brand/strands/shapes";

const GROWTH_SECONDS = 1.8;
const SCROLL_EASE_MS = 120;
/** A moment that looks good standing still, for people who prefer reduced motion. */
const STILL_TIME = 4;

interface AnimateOptions {
  canvas: HTMLCanvasElement;
  /** The value to ease towards, such as the scroll position. */
  getTarget: () => number;
  toScene: (value: number) => number;
  onScene?: (scene: number) => void;
  cross?: Stage["cross"];
}

/** Runs the strands while they are on screen. Returns a function that stops everything. */
export function animateStrands({ canvas, getTarget, toScene, onScene, cross }: AnimateOptions): () => void {
  const renderer = createStrandRenderer(canvas, cross);
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let value = getTarget();
  let started: number | null = null;
  let previous = 0;
  let request = 0;
  let needsDraw = true;

  const tick = (now: number): void => {
    started ??= now;
    const elapsed = Math.min(100, now - previous);
    previous = now;
    const target = getTarget();
    const isStill = motion.matches;
    const eased = isStill || Math.abs(target - value) < 0.0005 ? target : value + (target - value) * (1 - Math.exp(-elapsed / SCROLL_EASE_MS));
    if (!isStill || needsDraw || eased !== value) {
      value = eased;
      needsDraw = false;
      const scene = toScene(value);
      const seconds = (now - started) / 1000;
      const growth = isStill || scene > 0 ? 1 : 1 - (1 - Math.min(1, seconds / GROWTH_SECONDS)) ** 3;
      onScene?.(scene);
      renderer?.draw({ scene, time: isStill ? STILL_TIME : seconds, growth });
    }
    request = requestAnimationFrame(tick);
  };
  const stop = (): void => {
    cancelAnimationFrame(request);
    request = 0;
  };

  const sizes = new ResizeObserver(() => {
    renderer?.resize();
    needsDraw = true;
  });
  const visibility = new IntersectionObserver(([entry]) => {
    if (!entry?.isIntersecting) stop();
    else if (request === 0) request = requestAnimationFrame(tick);
  });
  const redraw = (): void => {
    needsDraw = true;
  };
  sizes.observe(canvas);
  visibility.observe(canvas);
  motion.addEventListener("change", redraw);
  return () => {
    stop();
    sizes.disconnect();
    visibility.disconnect();
    motion.removeEventListener("change", redraw);
  };
}
