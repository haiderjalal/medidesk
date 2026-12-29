/** Allows only paths on this site, so a crafted link cannot send users elsewhere after sign-in. */
export function safeRedirectPath(value: string | null | undefined): string | null {
  if (!value || !value.startsWith("/") || /[\\\u0000-\u001f]/.test(value)) return null;
  const base = "http://internal.invalid";
  try {
    const url = new URL(value, base);
    // "/.//evil.com" resolves to "//evil.com", which a browser reads as another site.
    if (url.origin !== base || url.pathname.startsWith("//")) return null;
    return `${url.pathname}${url.search}`;
  } catch {
    return null;
  }
}
