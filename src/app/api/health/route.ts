import { NextResponse } from "next/server";

import { isDatabaseHealthy } from "@/lib/observability/health";

// Without this the answer would be worked out once, during the build.
export const dynamic = "force-dynamic";

/** For an uptime service: 200 when the app and its database answer, otherwise 503. Says nothing else, because anyone can open it. */
export async function GET(): Promise<NextResponse> {
  const isHealthy = await isDatabaseHealthy();
  return NextResponse.json(
    { success: isHealthy, data: { status: isHealthy ? "ok" : "unavailable" } },
    { status: isHealthy ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
