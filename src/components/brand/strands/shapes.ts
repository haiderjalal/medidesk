/** The shapes the strands take, one per scene of the home page. Pure maths: no DOM, so it can be tested. */

export interface Point {
  x: number;
  y: number;
}

export interface Strand {
  /** Position in the bundle, from 0 to 1. */
  k: number;
  index: number;
  /** Fixed random values from 0 to 1, so every visit draws the same picture. */
  r1: number;
  r2: number;
  r3: number;
}

export interface Stage {
  width: number;
  height: number;
  /** Text sits below the picture instead of beside it. */
  isStacked: boolean;
  /** Centre of the cross and its size, as fractions of the stage and of its shorter side. */
  cross: { x: number; y: number; size: number };
}

type Shape = (strand: Strand, u: number, time: number, stage: Stage, out: Point) => void;

const TAU = Math.PI * 2;
const STACKED_BELOW = 900;

export function createStrands(count: number): Strand[] {
  let seed = 7;
  const random = (): number => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  return Array.from({ length: count }, (_, index) => ({ index, k: index / Math.max(1, count - 1), r1: random(), r2: random(), r3: random() }));
}

export function createStage(width: number, height: number, cross?: Stage["cross"]): Stage {
  const isStacked = width < STACKED_BELOW || width < height;
  return { width, height, isStacked, cross: cross ?? { x: isStacked ? 0.5 : 0.7, y: isStacked ? 0.33 : 0.52, size: 0.25 } };
}

/** Loose threads fan out from one point and stop at a ragged edge, clear of the headline. */
const fan: Shape = ({ k, r1, r2, r3 }, u, time, { width, height, isStacked }, out) => {
  const originX = width * 1.02;
  const edgeX = width * ((isStacked ? 0.06 : 0.52) + r1 * (isStacked ? 0.3 : 0.12));
  const spread = height * (isStacked ? 0.62 : 1.5);
  const wave = Math.sin(u * (3 + r2 * 4) + r3 * TAU - time * (0.5 + r2 * 0.5)) * height * 0.022 * u;
  out.x = originX + (edgeX - originX) * u;
  out.y = height * (isStacked ? 0.3 : 0.5) + (k - 0.5) * spread * u ** 1.5 + wave;
};

const bump = (distance: number, size: number): number => Math.exp(-((distance / size) ** 2));

/** One heartbeat centred on zero: the small rise, the sharp spike, then the slow wave. */
function heartbeat(d: number): number {
  return 0.12 * bump(d + 0.075, 0.02) - 0.16 * bump(d + 0.026, 0.012) + bump(d, 0.013) - 0.34 * bump(d - 0.027, 0.013) + 0.2 * bump(d - 0.095, 0.028);
}

/** Both beats across the stage, worked out once: every strand needs them on every frame. */
const BEAT_STEPS = 1024;
const BEATS = Float32Array.from({ length: BEAT_STEPS + 1 }, (_, step) => heartbeat(step / BEAT_STEPS - 0.34) + heartbeat(step / BEAT_STEPS - 0.71));

/** The threads gather into one heartbeat, tight in the middle and loose at both ends. */
const pulse: Shape = ({ k, r2, r3 }, u, time, { width, height, isStacked }, out) => {
  const looseness = Math.abs(2 * u - 1) ** 3;
  const amplitude = height * (isStacked ? 0.17 : 0.25) * (0.86 + 0.14 * r2);
  const wave = Math.sin(u * 7 + r3 * TAU - time * 0.6) * height * 0.012 * looseness;
  const beat = BEATS[Math.round(u * BEAT_STEPS)] ?? 0;
  // Thinner on the spikes, where a thick bundle would blur into one white block.
  const thickness = 0.06 * (1 - 0.75 * Math.min(1, Math.abs(beat) * 2)) + 0.3 * looseness;
  out.x = width * (-0.04 + 1.08 * u);
  out.y = height * (isStacked ? 0.36 : 0.42) - beat * amplitude + (k - 0.5) * height * thickness + wave;
};

const ARM = 0.36;
const CROSS: readonly (readonly [number, number])[] = [
  [-ARM, -1], [ARM, -1], [ARM, -ARM], [1, -ARM], [1, ARM], [ARM, ARM],
  [ARM, 1], [-ARM, 1], [-ARM, ARM], [-1, ARM], [-1, -ARM], [-ARM, -ARM],
];
const CROSS_SIDES = CROSS.map(([x, y], index) => {
  const [nextX, nextY] = CROSS[(index + 1) % CROSS.length] ?? [x, y];
  return { x, y, dx: nextX - x, dy: nextY - y, length: Math.hypot(nextX - x, nextY - y) };
});
const CROSS_PERIMETER = CROSS_SIDES.reduce((total, side) => total + side.length, 0);

function walkCross(position: number, out: Point): void {
  let remaining = (position - Math.floor(position)) * CROSS_PERIMETER;
  for (const side of CROSS_SIDES) {
    if (remaining <= side.length) {
      out.x = side.x + (side.dx * remaining) / side.length;
      out.y = side.y + (side.dy * remaining) / side.length;
      return;
    }
    remaining -= side.length;
  }
  out.x = -ARM;
  out.y = -1;
}

/** The threads weave the medical cross of the logo. */
const cross: Shape = ({ k, r1, r2 }, u, time, { width, height, cross: { x, y, size } }, out) => {
  walkCross(u + r1, out);
  const scale = size * Math.min(width, height) * (0.72 + 0.34 * k);
  const angle = Math.sin(time * 0.35 + r2 * TAU) * 0.055;
  const localX = out.x * scale;
  const localY = out.y * scale;
  out.x = width * x + localX * Math.cos(angle) - localY * Math.sin(angle);
  out.y = height * y + localX * Math.sin(angle) + localY * Math.cos(angle);
};

/** Two sealed spheres side by side. No thread ever crosses from one to the other. */
const spheres: Shape = ({ index, k, r1 }, u, time, { width, height, isStacked }, out) => {
  const isFirst = index % 2 === 0;
  const radius = isStacked ? Math.min(width * 0.21, height * 0.19) : Math.min(width * 0.125, height * 0.27);
  const centreX = width * (isStacked ? (isFirst ? 0.26 : 0.74) : isFirst ? 0.585 : 0.86);
  const angle = (u + r1) * TAU;
  const tilt = Math.cos(k * Math.PI + time * 0.12);
  const lean = isFirst ? 0.45 : -0.45;
  const localX = Math.cos(angle) * radius;
  const localY = Math.sin(angle) * radius * tilt;
  out.x = centreX + localX * Math.cos(lean) - localY * Math.sin(lean);
  out.y = height * (isStacked ? 0.34 : 0.5) + localX * Math.sin(lean) + localY * Math.cos(lean);
};

/** Light bursting from behind the dashboard. */
const burst: Shape = ({ k, r1, r2, r3 }, u, time, { width, height }, out) => {
  const angle = k * TAU + time * 0.02;
  const reach = 0.12 + (0.55 + 0.45 * r1) * u + Math.sin(time * 0.5 + r3 * TAU) * 0.015;
  const bend = angle + u * u * (r2 - 0.5) * 0.35;
  out.x = width * 0.5 + Math.cos(bend) * reach * width * 0.62;
  out.y = height * 0.6 + Math.sin(bend) * reach * height * 0.72;
};

export const SHAPES = [fan, pulse, cross, spheres, burst] as const;
export const LAST_SCENE = SHAPES.length - 1;

const clamp = (value: number): number => Math.min(1, Math.max(0, value));
const smooth = (value: number): number => value * value * (3 - 2 * value);
const next: Point = { x: 0, y: 0 };

/** Writes a strand's point at `scene`, where 1.5 is halfway between the second and third shapes. */
export function placePoint(strand: Strand, u: number, scene: number, time: number, stage: Stage, out: Point): void {
  const from = Math.min(LAST_SCENE, Math.max(0, Math.floor(scene)));
  SHAPES[from]?.(strand, u, time, stage, out);
  // Each strand leaves at its own moment, so the bundle unravels instead of sliding.
  const moved = smooth(clamp((scene - from - strand.r3 * 0.3) / 0.7));
  const target = SHAPES[from + 1];
  if (moved === 0 || !target) return;
  target(strand, u, time, stage, next);
  out.x += (next.x - out.x) * moved;
  out.y += (next.y - out.y) * moved;
}

/** Scroll in screens, and the scene shown there. Flat where people read, steep between. */
const TIMELINE: readonly (readonly [number, number])[] = [
  [0, 0], [0.35, 0], [1.15, 1], [1.75, 1], [2.55, 2], [3.15, 2], [3.95, 3], [4.55, 3], [5.45, 4], [6, 4],
];
export const STORY_SCREENS = 6;

export function getScene(screens: number): number {
  let [previousScreens, previousScene] = [0, 0];
  for (const [atScreens, scene] of TIMELINE) {
    if (screens < atScreens) return previousScene + ((scene - previousScene) * (screens - previousScreens)) / (atScreens - previousScreens);
    [previousScreens, previousScene] = [atScreens, scene];
  }
  return LAST_SCENE;
}

/** How visible a scene's text is, from 0 to 1. */
export function getTextOpacity(scene: number, index: number): number {
  return clamp(1.25 - Math.abs(scene - index) * 3.5);
}
