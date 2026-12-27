import { NextResponse } from "next/server";

import { recordActivity } from "@/features/authentication/services/session.service";
import { getAuthenticatedUser } from "@/lib/auth/guards";

/** Called by the browser after real input. The proxy has already ended idle sessions. */
export async function POST(): Promise<NextResponse> {
  if (!(await getAuthenticatedUser())) {
    return NextResponse.json({ success: false, message: "Please sign in to continue." }, { status: 401 });
  }
  await recordActivity();
  return NextResponse.json({ success: true });
}
