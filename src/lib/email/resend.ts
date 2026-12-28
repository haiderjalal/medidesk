import "server-only";

import { getEmailSettings } from "@/lib/env";

const TIMEOUT_MS = 10_000;
const ENDPOINT = "https://api.resend.com/emails";

export interface Email {
  to: string;
  /** Shown before the sending address. */
  fromName: string;
  replyTo: string | null;
  subject: string;
  text: string;
  html: string;
  /** Resend sends one message per key within 24 hours. */
  idempotencyKey: string;
}

export type SendResult = { sent: true } | {
  sent: false;
  /** Resend's own short code. Its longer message can contain an address, so it is dropped. */
  errorCode: string;
  canRetry: boolean;
  /** The next message would fail too, for example because of the daily limit or a wrong key. */
  affectsAll: boolean;
};

/** Quotes, brackets and line breaks could otherwise add an address or a header. */
export function toDisplayName(name: string): string {
  return name.replace(/[\u0000-\u001f\u007f"<>\\,;:@]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
}

export async function sendEmail(email: Email): Promise<SendResult> {
  const settings = getEmailSettings();
  if (!settings) return { sent: false, errorCode: "not_configured", canRetry: true, affectsAll: true };
  try {
    const response = await fetch(ENDPOINT, {
      method: "POST",
      headers: { Authorization: `Bearer ${settings.apiKey}`, "Content-Type": "application/json", "Idempotency-Key": email.idempotencyKey },
      body: JSON.stringify({
        from: `"${toDisplayName(email.fromName)}" <${settings.from}>`,
        to: [email.to],
        ...(email.replyTo ? { reply_to: email.replyTo } : {}),
        subject: email.subject.replace(/[\r\n]+/g, " "),
        text: email.text,
        html: email.html,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.ok) return { sent: true };
    const body = (await response.json().catch(() => null)) as { name?: unknown } | null;
    const errorCode = typeof body?.name === "string" && /^[a-z_]{1,50}$/.test(body.name) ? body.name : `http_${response.status}`;
    // A key used before with other content means that this message already went out.
    const isFinal = response.status === 400 || response.status === 422 || errorCode === "invalid_idempotent_request";
    return { sent: false, errorCode, canRetry: !isFinal, affectsAll: response.status === 401 || response.status === 403 || response.status === 429 };
  } catch {
    return { sent: false, errorCode: "unreachable", canRetry: true, affectsAll: true };
  }
}
