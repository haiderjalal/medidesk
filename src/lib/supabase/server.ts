import "server-only";

import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies, headers } from "next/headers";

import { getEnv } from "@/lib/env";
import { sessionCookieOptions } from "@/lib/supabase/cookies";
import { supabaseFetch } from "@/lib/supabase/fetch";

/** Acts as the signed-in user, so Row Level Security applies to every query. */
export async function createUserClient(): Promise<SupabaseClient> {
  const env = getEnv();
  const [store, requestHeaders] = await Promise.all([cookies(), headers()]);
  return createServerClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, {
    cookieOptions: sessionCookieOptions(env.SITE_URL),
    // Otherwise every session would be listed as this server instead of the person's device.
    global: { fetch: supabaseFetch, headers: { "User-Agent": requestHeaders.get("user-agent") ?? "" } },
    cookies: {
      getAll: () => store.getAll(),
      setAll: (values) => {
        try {
          for (const { name, value, options } of values) store.set(name, value, options);
        } catch {
          // Server Components cannot write cookies. The proxy has already refreshed the session.
        }
      },
    },
  });
}
