import type { ErrorCode } from "@/lib/errors";

export type ActionResult<T = undefined> =
  | { success: true; data: T }
  | { success: false; code: ErrorCode; message: string; fieldErrors?: Record<string, string[]> };
