import "server-only";

import { unstable_rethrow } from "next/navigation";
import { z } from "zod";

import { AppError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import type { ActionResult } from "@/types/action";

/** Validates input, runs the handler and turns every failure into a safe, typed result. */
export async function runAction<S extends z.ZodType, T>(
  name: string,
  schema: S,
  input: unknown,
  handler: (data: z.output<S>) => Promise<T>,
): Promise<ActionResult<T>> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      code: "VALIDATION",
      message: new AppError("VALIDATION").message,
      fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[]>,
    };
  }
  try {
    return { success: true, data: await handler(parsed.data) };
  } catch (error) {
    unstable_rethrow(error);
    const appError = error instanceof AppError ? error : new AppError("UNEXPECTED", { cause: error });
    if (appError.code === "UNEXPECTED" || appError.code === "UNAVAILABLE") {
      const cause = appError.cause as { code?: string; name?: string } | undefined;
      logger.error("action_failed", { action: name, code: appError.code, cause: cause?.code || cause?.name || "unknown" });
    }
    return { success: false, code: appError.code, message: appError.message };
  }
}
