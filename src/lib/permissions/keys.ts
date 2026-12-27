/** Mirrors public.permissions. A test fails if the two differ. */
export const PERMISSION_KEYS = [
  "patients.read", "patients.create", "patients.update",
  "appointments.read", "appointments.create", "appointments.update", "queue.manage",
  "consultations.read", "consultations.create", "consultations.sign",
  "prescriptions.read", "prescriptions.create", "prescriptions.sign",
  "documents.read", "documents.create",
  "invoices.read", "invoices.create", "payments.record", "refunds.approve", "reports.read",
  "services.manage", "availability.manage", "availability.manage_own", "templates.manage",
  "clinic.settings.manage", "staff.manage", "audit.read",
] as const;

export type PermissionKey = (typeof PERMISSION_KEYS)[number];
