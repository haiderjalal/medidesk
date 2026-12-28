import { createServerClient } from "@supabase/ssr";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";

import { ACTIVITY_COOKIE, isSessionIdle } from "@/lib/auth/activity";
import { getEnv } from "@/lib/env";
import { buildContentSecurityPolicy } from "@/lib/security/contentSecurityPolicy";
import { sessionCookieOptions } from "@/lib/supabase/cookies";
import { supabaseFetch } from "@/lib/supabase/fetch";

const SIGNED_IN_PREFIXES = ["/app", "/platform", "/portal", "/onboarding", "/select-clinic", "/two-step", "/account"];

/**
 * Refreshes the session, ends idle ones, sets the CSP and redirects signed-out visitors.
 * This is a convenience, not a security boundary: pages and actions authorize themselves.
 */
export async function proxy(request: NextRequest): Promise<NextResponse> {
  const env = getEnv();
  const policy = buildContentSecurityPolicy({
    nonce: Buffer.from(crypto.randomUUID()).toString("base64"),
    isDevelopment: process.env.NODE_ENV === "development",
    isHttps: env.SITE_URL.startsWith("https://"),
  });
  request.headers.set("Content-Security-Policy", policy);

  let response = NextResponse.next({ request });
  const supabase = createServerClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, {
    cookieOptions: sessionCookieOptions(env.SITE_URL),
    global: { fetch: supabaseFetch, headers: { "User-Agent": request.headers.get("user-agent") ?? "" } },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (values, headers) => {
        for (const { name, value } of values) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of values) response.cookies.set(name, value, options);
        for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
      },
    },
  });
  // Checks the token's signature here, without a network call. Pages and actions still ask Supabase, which also knows about ended sessions.
  const { data, error } = await supabase.auth.getClaims();
  const isIdle = data !== null && isSessionIdle(request.cookies.get(ACTIVITY_COOKIE)?.value);
  if (isIdle) {
    await supabase.auth.signOut({ scope: "local" });
    // Also drop the cookies ourselves, in case Supabase could not be reached.
    const names = request.cookies.getAll().map(({ name }) => name).filter((name) => name.startsWith("sb-") || name === ACTIVITY_COOKIE);
    for (const name of names) request.cookies.delete(name);
    const signedOut = NextResponse.next({ request });
    for (const cookie of response.cookies.getAll()) signedOut.cookies.set(cookie);
    for (const name of names) signedOut.cookies.set(name, "", { path: "/", maxAge: 0 });
    response = signedOut;
  }

  const { pathname } = request.nextUrl;
  const needsUser = SIGNED_IN_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
  // When Supabase does not answer, the person is not signed out. The page checks again and shows an error.
  const isSignedOut = !data && !isAuthRetryableFetchError(error);
  if ((isSignedOut || isIdle) && needsUser) {
    const target = isIdle ? "/login?reason=idle" : `/login?next=${encodeURIComponent(pathname)}`;
    const redirect = NextResponse.redirect(new URL(target, request.url));
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    return redirect;
  }
  response.headers.set("Content-Security-Policy", policy);
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg).*)"],
};
