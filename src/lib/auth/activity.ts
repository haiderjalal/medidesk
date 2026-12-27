import { SERVER_IDLE_LIMIT_MS } from "@/config/session";

export const ACTIVITY_COOKIE = "medidesk_activity";

interface ActivityCookie {
  name: string;
  value: string;
  httpOnly: true;
  sameSite: "lax";
  secure: boolean;
  path: "/";
  maxAge: number;
}

export function buildActivityCookie(siteUrl: string, now = Date.now()): ActivityCookie {
  return {
    name: ACTIVITY_COOKIE,
    value: String(now),
    httpOnly: true,
    sameSite: "lax",
    secure: siteUrl.startsWith("https://"),
    path: "/",
    maxAge: SERVER_IDLE_LIMIT_MS / 1000,
  };
}

/** A missing or unreadable record counts as idle, so the check fails safe. */
export function isSessionIdle(cookieValue: string | undefined, now = Date.now()): boolean {
  if (!cookieValue || !/^\d{13}$/.test(cookieValue)) return true;
  const age = now - Number(cookieValue);
  return age > SERVER_IDLE_LIMIT_MS || age < -SERVER_IDLE_LIMIT_MS;
}
