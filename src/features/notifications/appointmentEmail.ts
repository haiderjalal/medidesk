import { formatDay, formatTime, getLocalParts } from "@/lib/dates/calendar";

export const NOTIFICATION_KINDS = ["confirmed", "moved", "cancelled", "reminder"] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

interface AppointmentEmailInput {
  kind: NotificationKind;
  startsAt: string;
  timezone: string;
  clinicName: string;
  /** The portal or the clinic's public page. */
  link: string | null;
}

const COPY: Record<NotificationKind, { subject: (clinic: string) => string; lead: (clinic: string) => string }> = {
  confirmed: { subject: (clinic) => `Appointment confirmed at ${clinic}`, lead: (clinic) => `Your appointment at ${clinic} is confirmed for:` },
  moved: { subject: (clinic) => `New appointment time at ${clinic}`, lead: (clinic) => `Your appointment at ${clinic} has moved. The new time is:` },
  cancelled: { subject: (clinic) => `Appointment cancelled at ${clinic}`, lead: (clinic) => `Your appointment at ${clinic} was cancelled. It was for:` },
  reminder: { subject: (clinic) => `Reminder: appointment tomorrow at ${clinic}`, lead: (clinic) => `This is a reminder of your appointment at ${clinic}:` },
};
const FOOTER = "To change it, please contact the clinic. To stop these emails, tell the clinic or turn them off in the patient portal.";

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);

/** Says which clinic and when, and nothing about the patient, the doctor or the reason: others may read this inbox. */
export function writeAppointmentEmail({ kind, startsAt, timezone, clinicName, link }: AppointmentEmailInput): { subject: string; text: string; html: string } {
  const when = `${formatDay(getLocalParts(startsAt, timezone).day, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}, ${formatTime(startsAt, timezone)}`;
  const lead = COPY[kind].lead(clinicName);
  const paragraph = (content: string) => `<p style="margin:0 0 16px">${content}</p>`;
  return {
    subject: COPY[kind].subject(clinicName),
    text: [lead, when, ...(link ? [link] : []), FOOTER].join("\n\n"),
    html: `<!doctype html><html lang="en"><body style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#1f2937;margin:0;padding:24px">${paragraph(escapeHtml(lead))}${paragraph(`<strong>${escapeHtml(when)}</strong>`)}${link ? paragraph(`<a href="${escapeHtml(link)}">${escapeHtml(link)}</a>`) : ""}<p style="margin:24px 0 0;font-size:13px;color:#4b5563">${FOOTER}</p></body></html>`,
  };
}
