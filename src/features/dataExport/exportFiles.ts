export interface ExportFile {
  label: string;
  /** In the order of the cells in the database function `private.export_page`. */
  headings: readonly string[];
}

const PATIENT = ["Patient number", "Patient"] as const;

export const EXPORT_FILES = {
  patients: { label: "Patients", headings: [...PATIENT, "Gender", "Date of birth", "Date of birth is estimated", "Phone", "Email", "Address", "City", "Status", "ID numbers", "Registered"] },
  contacts: { label: "Family and emergency contacts", headings: [...PATIENT, "Contact", "Relationship", "Phone", "Emergency contact", "Guardian", "Active"] },
  consents: { label: "Consents", headings: [...PATIENT, "Consent", "Version", "Given", "Method", "Recorded by", "Recorded"] },
  allergies: { label: "Allergies", headings: [...PATIENT, "Allergy", "Severity", "Reaction", "Status", "Recorded by", "Recorded"] },
  "medical-history": { label: "Medical history", headings: [...PATIENT, "Category", "Description", "Since", "Status", "Recorded by", "Recorded"] },
  "current-medicines": { label: "Medicines patients take", headings: [...PATIENT, "Medicine", "Dosage", "Started", "Stopped", "Status", "Recorded by", "Recorded"] },
  visits: { label: "Visits", headings: [...PATIENT, "Doctor", "Started", "Completed", "Status", "Reason cancelled"] },
  "signed-notes": { label: "Signed notes, with every correction", headings: [...PATIENT, "Visit", "Version", "Signed", "Signed by", "Reason for correction", "Main complaint", "Subjective", "Objective", "Assessment", "Plan", "Follow-up", "Diagnoses", "Vitals", "Procedures", "Specialty questions"] },
  prescriptions: { label: "Prescriptions, one row for each medicine", headings: ["Prescription", ...PATIENT, "Doctor", "Signed", "Status", "Reason voided", "Medicine", "Strength", "Dose", "Frequency", "Duration", "Quantity", "Instructions", "Advice"] },
  appointments: { label: "Appointments", headings: [...PATIENT, "Doctor", "Service", "Starts", "Ends", "Status", "Note", "Reason cancelled", "Booked"] },
  "waiting-room": { label: "Waiting room", headings: ["Date", "Token", ...PATIENT, "Doctor", "Walk-in", "Urgent", "Status", "Called", "Started", "Finished"] },
  invoices: { label: "Invoices", headings: ["Invoice", ...PATIENT, "Doctor", "Issued", "Status", "Reason cancelled", "Subtotal (PKR)", "Discount (PKR)", "Reason for discount", "Tax (PKR)", "Total (PKR)", "Note"] },
  "invoice-lines": { label: "Invoice lines", headings: ["Invoice", "Description", "Quantity", "Price each (PKR)", "Total (PKR)"] },
  payments: { label: "Payments and refunds", headings: ["Kind", "Receipt", "For payment", "Invoice", ...PATIENT, "Date", "Amount (PKR)", "Method", "Reference", "Reason for refund", "Recorded by"] },
  "intake-answers": { label: "Answers to intake forms", headings: [...PATIENT, "Form", "Sent in", "Status", "Answers"] },
  documents: { label: "List of documents", headings: [...PATIENT, "Title", "Category", "File name", "Type", "Size in bytes", "Archived", "Uploaded by", "Uploaded"] },
} as const satisfies Record<string, ExportFile>;

export type ExportKind = keyof typeof EXPORT_FILES;

export const EXPORT_KINDS = Object.keys(EXPORT_FILES) as [ExportKind, ...ExportKind[]];
