import { describe, expect, it } from "vitest";

import { createStage, createStrands, getScene, getTextOpacity, LAST_SCENE, placePoint, STORY_SCREENS } from "@/components/brand/strands/shapes";

const strands = createStrands(40);
const SIZES = [[1440, 900], [375, 812]] as const;

function place(index: number, u: number, scene: number, size: readonly [number, number] = SIZES[0]): { x: number; y: number } {
  const out = { x: 0, y: 0 };
  const strand = strands[index];
  if (!strand) throw new Error("No such strand");
  placePoint(strand, u, scene, 3, createStage(...size), out);
  return out;
}

describe("the home page story", () => {
  it("only moves forward, pauses on every scene and ends on the last", () => {
    let previous = 0;
    for (let screens = 0; screens <= STORY_SCREENS; screens += 0.05) {
      const scene = getScene(screens);
      expect(scene).toBeGreaterThanOrEqual(previous);
      previous = scene;
    }
    expect([0.2, 1.4, 2.8, 4.2, 5.8].map(getScene)).toEqual([0, 1, 2, 3, 4]);
    expect(getScene(99)).toBe(LAST_SCENE);
  });

  it("never shows two scenes' text at full strength together", () => {
    expect(getTextOpacity(2, 2)).toBe(1);
    expect(getTextOpacity(2, 1)).toBe(0);
    expect(getTextOpacity(1.5, 1)).toBe(0);
    expect(getTextOpacity(1.5, 2)).toBe(0);
  });

  it("keeps every point finite, between scenes too", () => {
    for (const size of SIZES) {
      for (let scene = 0; scene <= LAST_SCENE; scene += 0.25) {
        for (const { index } of strands) {
          const { x, y } = place(index, index / 39, scene, size);
          expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true);
        }
      }
    }
  });

  it("does not jump when one scene hands over to the next", () => {
    for (let scene = 1; scene <= LAST_SCENE; scene++) {
      const before = place(5, 0.4, scene - 0.0001);
      const after = place(5, 0.4, scene);
      expect(Math.hypot(before.x - after.x, before.y - after.y)).toBeLessThan(1);
    }
  });

  it("keeps the two clinics' threads apart", () => {
    for (const [width, height] of SIZES) {
      const xs = strands.map(({ index }) => Array.from({ length: 60 }, (_, step) => place(index, step / 59, 3, [width, height]).x));
      const first = Math.max(...xs.filter((_, index) => index % 2 === 0).flat());
      const second = Math.min(...xs.filter((_, index) => index % 2 === 1).flat());
      expect(second - first).toBeGreaterThan(8);
    }
  });
});
