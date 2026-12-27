import type { CookieOptionsWithName } from "@supabase/ssr";

/** The browser never needs the token, so scripts cannot read it. */
export function sessionCookieOptions(siteUrl: string): CookieOptionsWithName {
  return { httpOnly: true, sameSite: "lax", secure: siteUrl.startsWith("https://"), path: "/" };
}
