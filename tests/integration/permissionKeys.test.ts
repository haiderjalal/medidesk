import { expect, it } from "vitest";

import { PERMISSION_KEYS } from "@/lib/permissions/keys";

import { TestDatabase } from "../support/database";

it("the app and the database define the same permissions", async () => {
  const db = await TestDatabase.create();
  const rows = await db.admin<{ key: string }>("select key from public.permissions");
  expect(rows.map((row) => row.key).sort()).toEqual([...PERMISSION_KEYS].sort());
});
