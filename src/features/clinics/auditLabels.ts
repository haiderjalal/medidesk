const LABELS: Record<string, string> = {
  "clinic.created": "Clinic created",
  "clinics.updated": "Clinic details changed",
  "clinic_locations.updated": "Location changed",
  "clinic_locations.created": "Location added",
  "clinic.specialties_changed": "Specialties changed",
  "doctor_profiles.created": "Doctor profile added",
  "doctor_profiles.updated": "Doctor profile changed",
  "invitation.created": "Invitation created",
  "invitation.revoked": "Invitation revoked",
  "member.joined": "Staff member joined",
  "member.updated": "Staff role or status changed",
  "member.permission_changed": "Individual permission changed",
  "role.saved": "Role saved",
  "platform.clinic_status_changed": "Clinic status changed by MediDesk",
  "platform.subscription_extended": "Subscription end date changed by MediDesk",
};

interface AuditSummary {
  action: string;
  metadata: Record<string, unknown>;
}

export function describeAuditAction({ action, metadata }: AuditSummary): string {
  const label = LABELS[action] ?? action;
  if (Array.isArray(metadata.fields)) return `${label}: ${metadata.fields.join(", ").replaceAll("_", " ")}`;
  if (typeof metadata.reason === "string") return `${label}: ${metadata.reason}`;
  return label;
}
