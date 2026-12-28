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
  "patients.created": "Patient registered",
  "patients.updated": "Patient details changed",
  "patient_contacts.created": "Patient contact added",
  "patient_contacts.updated": "Patient contact changed",
  "patient_identifiers.created": "Patient ID number added",
  "patient_identifiers.updated": "Patient ID number changed",
  "patient_medical_history.created": "Medical history entry added",
  "patient_medical_history.updated": "Medical history entry changed",
  "allergies.created": "Allergy recorded",
  "allergies.updated": "Allergy entry changed",
  "patient_medications.created": "Medication recorded",
  "patient_medications.updated": "Medication entry changed",
  "documents.created": "Document upload started",
  "documents.updated": "Document changed",
  "services.created": "Service added",
  "services.updated": "Service changed",
  "availability.hours_changed": "Working hours changed",
  "availability_exceptions.created": "Leave, holiday or extra hours added",
  "availability_exceptions.updated": "Leave, holiday or extra hours changed",
  "appointment.booked": "Appointment booked",
  "appointment.rescheduled": "Appointment moved",
  "appointment.status_changed": "Appointment status changed",
  "queue.walk_in_added": "Walk-in added to the queue",
  "consultation.started": "Consultation started",
  "consultation.signed": "Consultation note signed",
  "consultation.amended": "Consultation note corrected",
  "consultation.cancelled": "Consultation cancelled",
  "prescription.signed": "Prescription signed",
  "prescription.voided": "Prescription voided",
  "medications.created": "Medicine added to the list",
  "medications.updated": "Medicine list changed",
  "prescription_templates.created": "Prescription set saved",
  "prescription_templates.updated": "Prescription set changed",
  "invoice.issued": "Invoice issued",
  "invoice.discounted": "Discount given on an invoice",
  "invoice.voided": "Invoice cancelled",
  "payment.recorded": "Payment recorded",
  "refund.recorded": "Refund recorded",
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
  if (typeof metadata.status === "string") return `${label}: ${metadata.status.replaceAll("_", " ")}`;
  if (typeof metadata.reason === "string") return `${label}: ${metadata.reason}`;
  return label;
}
