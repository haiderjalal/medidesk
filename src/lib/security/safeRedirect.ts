/** Allows only paths on this site, so a crafted link cannot send users elsewhere after sign-in. */
export function safeRedirectPath(value: string | null | undefined): string | null {
  if (!value || !value.startsWith("/") || /[\\\u0000-\u001f]/.test(value)) return null;
  const base = "http://internal.invalid";
  try {
    const url = new URL(value, base);
    return url.origin === base ? `${url.pathname}${url.search}` : null;
  } catch {
    return null;
  }
}
