import { registerOTel } from "@vercel/otel";

import { privateSpans } from "@/lib/observability/privateSpans";

/** Traces go to Vercel's tracing integration or OTEL_EXPORTER_OTLP_ENDPOINT. With neither, only the timing logs remain. */
export function register(): void {
  // Supabase calls get their own span in src/lib/supabase/fetch.ts, without the address.
  process.env.NEXT_OTEL_FETCH_DISABLED = "1";
  registerOTel({ serviceName: "medidesk", instrumentations: [], spanProcessors: [privateSpans, "auto"] });
}
