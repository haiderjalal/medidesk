import type { Configuration } from "@vercel/otel";

import { logger } from "@/lib/logger";

type SpanProcessor = Exclude<NonNullable<Configuration["spanProcessors"]>[number], string>;
type Span = Parameters<SpanProcessor["onEnd"]>[0];

/** Anything else is dropped: addresses can hold patient IDs and invitation tokens, and errors can quote data. */
const ALLOWED_ATTRIBUTES = new Set([
  "http.method", "http.route", "http.status_code", "medidesk.call", "next.route", "next.rsc", "next.span_type", "operation.name",
]);
const TIMED_SPANS: Record<string, string> = { "BaseServer.handleRequest": "page", "Middleware.execute": "proxy" };

function removePrivateData(span: Span): void {
  for (const key of Object.keys(span.attributes)) if (!ALLOWED_ATTRIBUTES.has(key)) delete span.attributes[key];
  span.events.length = 0;
  span.links.length = 0;
  const { "medidesk.call": call, "http.method": method, "next.route": route, "next.span_type": type } = span.attributes;
  // The readable span is typed as read-only, but it is the object every later exporter receives.
  const target = span as { name: string; status: { code: number } };
  target.name = call ? `supabase ${call}` : [method, route].filter(Boolean).join(" ") || String(type ?? "internal");
  target.status = { code: span.status.code };
}

/** One line per request, from which response times such as P95 can be worked out. */
function logDuration(span: Span): void {
  const stage = TIMED_SPANS[String(span.attributes["next.span_type"])];
  if (!stage) return;
  logger.info("request_timed", {
    stage,
    method: String(span.attributes["http.method"] ?? "unknown"),
    route: String(span.attributes["next.route"] ?? "unknown"),
    status: Number(span.attributes["http.status_code"] ?? 0),
    durationMs: Math.round(span.duration[0] * 1000 + span.duration[1] / 1e6),
  });
}

/** Must come before every other processor, so that nothing is exported before it is cleaned. */
export const privateSpans: SpanProcessor = {
  onStart: () => undefined,
  onEnd: (span) => {
    removePrivateData(span);
    logDuration(span);
  },
  forceFlush: () => Promise.resolve(),
  shutdown: () => Promise.resolve(),
};
