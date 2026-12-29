import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";

import type { Page } from "@playwright/test";
import type { AxeResults } from "axe-core";

const RULES = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"];
const source = readFile(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");

/** Problems an automatic check can find on the page as it is now. It cannot find them all. */
export async function findAccessibilityProblems(page: Page): Promise<string[]> {
  await page.evaluate(await source);
  const { violations } = await page.evaluate((runOnly) => (window as unknown as { axe: { run: (options: object) => Promise<AxeResults> } }).axe.run({ runOnly }), RULES);
  return violations.map(({ id, impact, nodes }) => `${new URL(page.url()).pathname}: ${impact} ${id}, ${nodes.length}x, ${nodes[0]?.html.slice(0, 160)}`);
}
