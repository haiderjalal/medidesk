import "server-only";

import { AppError } from "@/lib/errors";
import { logger } from "@/lib/logger";

const HEADERS = { "Cache-Control": "private, no-store" };

/** Sends the browser to a link that expires within a minute, or explains why not. */
export async function respondWithDocument(createLink: () => Promise<string>): Promise<Response> {
  try {
    return new Response(null, { status: 302, headers: { ...HEADERS, Location: await createLink() } });
  } catch (error) {
    const appError = error instanceof AppError ? error : new AppError("UNEXPECTED");
    if (appError.code === "UNEXPECTED" || appError.code === "UNAVAILABLE") logger.error("open_document_failed", { cause: (appError.cause as { code?: string } | undefined)?.code ?? "unknown" });
    const status = { UNAUTHENTICATED: 401, FORBIDDEN: 403, UNEXPECTED: 500, UNAVAILABLE: 503 }[appError.code as string] ?? 404;
    return new Response(appError.message, { status, headers: { ...HEADERS, "Content-Type": "text/plain; charset=utf-8" } });
  }
}
