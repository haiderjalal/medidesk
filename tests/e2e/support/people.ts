import type { APIRequestContext } from "@playwright/test";

import { emailOf, PASSWORD, PEOPLE } from "./seed.mjs";

export { emailOf, PASSWORD };
export type Person = keyof typeof PEOPLE;

export const stateOf = (person: Person): string => `test-results/.auth/${person}.json`;

export interface SeedIds { clinic: string; patient: string; visit: string; privateVisit: string; account: string; otherClinic: string; otherPatient: string }

/** Record IDs change with every run, so the stand-in is asked for them. */
export async function getIds(request: APIRequestContext): Promise<SeedIds> {
  return (await (await request.get("http://localhost:3212/ids")).json()) as SeedIds;
}
