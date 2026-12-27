import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { buildMigratedSnapshot } from "./database";

/** Applies the migrations once; every test database starts from a copy of the result. */
export default async function setup(): Promise<() => Promise<void>> {
  const directory = await mkdtemp(join(tmpdir(), "medidesk-test-"));
  const file = join(directory, "migrated.tar");
  await writeFile(file, await buildMigratedSnapshot());
  process.env.MEDIDESK_TEST_SNAPSHOT = file;
  return () => rm(directory, { recursive: true, force: true });
}
