import type { Tone } from "@/components/shared/StatusBadge";

export const GENDER_LABELS = { female: "Female", male: "Male", other: "Other", unknown: "Not recorded" } as const;

export const PATIENT_STATUS: Record<"active" | "archived" | "deceased", { label: string; tone: Tone }> = {
  active: { label: "Active", tone: "success" },
  archived: { label: "Archived", tone: "neutral" },
  deceased: { label: "Deceased", tone: "neutral" },
};

export const IDENTIFIER_LABELS = { cnic: "CNIC", b_form: "B-Form", passport: "Passport", other: "Other ID" } as const;
export const CONSENT_LABELS = { treatment: "Treatment", data_use: "Keeping their records", messages: "Receiving messages" } as const;
export const CONSENT_METHODS = { verbal: "Said it", written: "Signed on paper", digital: "Agreed on a device" } as const;
export const HISTORY_LABELS = {
  condition: "Condition", surgery: "Surgery", family: "Family history", social: "Social history", immunisation: "Immunisation", other: "Other",
} as const;
export const SEVERITY_LABELS = { mild: "Mild", moderate: "Moderate", severe: "Severe", unknown: "Severity unknown" } as const;
export const DOCUMENT_LABELS = {
  lab_report: "Lab report", imaging: "Imaging", referral: "Referral", prescription: "Prescription", consent_form: "Consent form", other: "Other",
} as const;
