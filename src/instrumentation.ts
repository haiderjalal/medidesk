import { registerOTel } from "@vercel/otel";
import type { Instrumentation } from "next";

import { logger } from "@/lib/logger";
import { privateSpans } from "@/lib/observability/privateSpans";

/** Traces go to Vercel's tracing integration or OTEL_EXPORTER_OTLP_ENDPOINT. With neither, only the timing logs remain. */
export function register(): void {
  // Supabase calls get their own span in src/lib/supabase/fetch.ts, without the address.
  process.env.NEXT_OTEL_FETCH_DISABLED = "1";
  registerOTel({ serviceName: "medidesk", instrumentations: [], spanProcessors: [privateSpans, "auto"] });
}

/** One searchable line for each page or action that failed. The address and the message can hold patient details, so neither is logged. */
export const onRequestError: Instrumentation.onRequestError = (error, _request, { routePath, routeType }) => {
  const { digest, code } = (error ?? {}) as { digest?: string; code?: string };
  logger.error("request_failed", { route: routePath, kind: routeType, code, digest });
};
