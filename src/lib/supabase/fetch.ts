import { SpanKind, SpanStatusCode, trace } from "@opentelemetry/api";

import { logger } from "@/lib/logger";
import { describeSupabaseCall } from "@/lib/observability/describeSupabaseCall";

const TIMEOUT_MS = 10_000;
/** Medical files can be 4 MB. */
const FILE_TIMEOUT_MS = 30_000;

/** Every Supabase client uses this, so that a stalled service cannot hold a page open. */
export const supabaseFetch: typeof fetch = (input, init) => {
  const call = describeSupabaseCall(input instanceof Request ? input.url : String(input));
  const method = init?.method ?? (input instanceof Request ? input.method : "GET");
  const timeout = AbortSignal.timeout(call.startsWith("storage/") ? FILE_TIMEOUT_MS : TIMEOUT_MS);
  const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
  const attributes = { "medidesk.call": call, "http.method": method };
  return trace.getTracer("medidesk").startActiveSpan(`supabase ${call}`, { kind: SpanKind.CLIENT, attributes }, async (span) => {
    try {
      const response = await fetch(input, { ...init, signal });
      span.setAttribute("http.status_code", response.status);
      if (response.status >= 500) span.setStatus({ code: SpanStatusCode.ERROR });
      return response;
    } catch (error) {
      span.setStatus({ code: SpanStatusCode.ERROR });
      logger.error("supabase_unreachable", { call, method, timedOut: timeout.aborted });
      // Supabase's client repeats failed reads, except aborted ones. Repeating a timeout would multiply the wait.
      throw timeout.aborted ? new DOMException("Supabase did not answer in time", "AbortError") : error;
    } finally {
      span.end();
    }
  });
};
