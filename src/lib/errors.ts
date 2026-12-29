const MESSAGES = {
  UNAUTHENTICATED: "Please sign in to continue.",
  SECOND_STEP_REQUIRED: "Please enter the code from your authenticator app to continue.",
  INVALID_CODE: "That code did not work. Check your phone's clock is set automatically, then try the newest code.",
  TOO_MANY_AUTHENTICATORS: "You have reached the limit. Remove an authenticator you no longer use first.",
  UNAVAILABLE: "MediDesk is not responding right now. If you were saving something, check whether it was saved before you try again.",
  FORBIDDEN: "You do not have permission to do this.",
  VALIDATION: "Please check the highlighted fields.",
  RATE_LIMITED: "Too many attempts. Please wait a few minutes and try again.",
  INVALID_CREDENTIALS: "The email or password is incorrect.",
  EMAIL_NOT_CONFIRMED: "Please confirm your email address first, using the link we sent you.",
  WEAK_PASSWORD: "Please choose a stronger password.",
  CLINIC_CHANGED: "You switched clinics in another tab. Reload this page and try again.",
  CLINIC_READ_ONLY: "This clinic is read-only because its subscription is not active.",
  WRONG_PASSWORD: "That password is not correct.",
  EXPORT_EXPIRED: "This export has closed. Enter your password again to open a new one.",
  EXPORT_NOT_FOUND: "This file could not be found.",
  CLINIC_NOT_FOUND: "This clinic could not be found.",
  SLUG_TAKEN: "This web address is already taken.",
  ALREADY_MEMBER: "This person already belongs to the clinic.",
  INVITATION_INVALID: "This invitation is no longer valid, or was sent to a different email address.",
  MEMBER_NOT_FOUND: "This staff member could not be found.",
  ROLE_NOT_FOUND: "This role could not be found or cannot be edited.",
  CANNOT_CHANGE_SELF: "You cannot change your own access. Ask another owner.",
  LAST_OWNER: "A clinic must keep at least one active owner.",
  REASON_REQUIRED: "Please give a reason of at least 5 characters.",
  INVALID_DATE: "Please choose a date in the future.",
  SUBSCRIPTION_NOT_FOUND: "This clinic has no current subscription.",
  PATIENT_NOT_FOUND: "This patient could not be found.",
  IDENTIFIER_TAKEN: "Another patient in this clinic already has this ID number. Search for it to find them.",
  DOCUMENT_NOT_FOUND: "This document could not be found.",
  FILE_TYPE: "Please choose a PDF, JPEG, PNG or WebP file.",
  FILE_TOO_LARGE: "This file is larger than 4 MB. Please choose a smaller one.",
  UPLOAD_FAILED: "The file could not be stored. Please try again.",
  PATIENT_NOT_ACTIVE: "This patient is archived or deceased. Restore the record first.",
  DOCTOR_UNAVAILABLE: "This doctor is not currently seeing patients here.",
  SERVICE_UNAVAILABLE: "This doctor does not offer that service.",
  SERVICE_NAME_TAKEN: "You already have a service with this name.",
  HOURS_OVERLAP: "Some of these hours overlap. Please check each day.",
  SLOT_UNAVAILABLE: "Someone else has just taken this time. Please choose another.",
  OUTSIDE_HOURS: "The doctor is not working for the whole of this time.",
  TIME_PASSED: "This time has already passed.",
  APPOINTMENT_NOT_FOUND: "This appointment could not be found.",
  STATUS_NOT_ALLOWED: "This has already been changed by someone else, or that step is not possible now.",
  TOO_EARLY: "You can mark a no-show only after the appointment's start time.",
  NOT_TODAY: "You can check someone in only on the day of the appointment.",
  ALREADY_IN_QUEUE: "This patient is already waiting for this doctor.",
  NOT_A_DOCTOR: "Only someone with an active doctor profile in this clinic can do this.",
  NOT_YOUR_RECORD: "Only the doctor who saw the patient can do this.",
  CONSULTATION_NOT_FOUND: "This consultation could not be found.",
  PRESCRIPTION_NOT_FOUND: "This prescription could not be found.",
  RECORD_SIGNED: "This is already finished and can no longer be edited. Reload the page to see it.",
  DRAFT_CHANGED: "This was changed in another tab or on another device. Copy anything you still need, then reload the page.",
  NOTE_EMPTY: "Write something in the note, or add a diagnosis, before signing.",
  NOT_SIGNED: "This is not signed, or was already voided.",
  NOTHING_CHANGED: "You have not changed anything yet.",
  INVOICE_NOT_FOUND: "This invoice could not be found.",
  INVOICE_FINISHED: "This invoice is already issued and can no longer be changed. Reload the page to see it.",
  INVOICE_NOT_OPEN: "This invoice is not open. It may have been cancelled. Reload the page to see it.",
  INVOICE_EMPTY: "Add at least one line first.",
  INVOICE_HAS_PAYMENT: "Money has been paid on this invoice. Refund it first, then cancel the invoice.",
  PRICE_CHANGED: "The fee of one of these services has changed. Remove that line and add it again.",
  DISCOUNT_TOO_LARGE: "The discount is more than the invoice.",
  DISCOUNT_REASON_REQUIRED: "Please say why you are giving a discount, in at least 5 characters.",
  OVERPAID: "This is more than is still owed. Someone may have just taken a payment. Reload the page to see it.",
  REFERENCE_REQUIRED: "Enter the transaction number.",
  ALREADY_RECORDED: "This was already recorded with other details. Reload the page to see it.",
  PAYMENT_NOT_FOUND: "This payment could not be found.",
  REFUND_TOO_LARGE: "This is more than is left of the payment. Reload the page to see what was already refunded.",
  NOT_CHECKED_IN: "Check the patient in first.",
  PRESCRIPTION_INCOMPLETE: "Add at least one medicine, and give each one a dose and how often to take it.",
  REGISTRATION_REQUIRED: "Your registration number is missing, and it must appear on prescriptions. A clinic owner can add it under Staff.",
  ALLERGY_REASON_REQUIRED: "A medicine matches a recorded allergy. Give your reason before signing.",
  DRAFT_EXISTS: "This consultation already has a draft prescription. Sign or discard that one first.",
  HAS_PRESCRIPTION: "This consultation has a signed prescription. Void it first.",
  PLAN_LIMIT_STAFF: "Your plan has no room for another person. Choose a larger plan under Subscription, or remove someone first.",
  PLAN_LIMIT_DOCTORS: "Your plan has no room for another doctor. Choose a larger plan under Subscription, or remove a doctor first.",
  PLAN_NOT_FOUND: "This plan is not offered any more. Reload the page and choose another.",
  SUPPORT_REQUEST_NOT_FOUND: "This request could not be found.",
  SUPPORT_ACCESS_NOT_OPEN: "This was already answered, or its time is up. Reload the page to see it.",
  SUPPORT_ACCESS_WAITING: "You already asked this clinic. Wait for an owner to answer.",
  SUPPORT_ACCESS_REQUIRED: "An owner of this clinic has not allowed access, or the time is up.",
  TEMPLATE_NOT_FOUND: "This template is no longer in use. Reload the page and choose another.",
  NAME_TAKEN: "This name is already in the list.",
  PORTAL_NOTHING_TO_CHECK: "Add the patient's phone number or exact birth date first. It is used to check who opens the link.",
  PORTAL_INVITATION_INVALID: "This link is no longer valid. Ask your clinic for a new one.",
  PORTAL_STAFF_ACCOUNT: "This account works at the clinic, so it cannot also be used for the clinic's patient portal. Use a different email address.",
  PORTAL_DETAILS_WRONG: "That does not match what the clinic has. Check it and try again.",
  CANNOT_SHARE: "This cannot be shared. It may be unsigned, voided or archived.",
  ONLINE_BOOKING_CLOSED: "This clinic is not taking online bookings now. Please call the clinic.",
  TOO_MANY_REQUESTS: "Too many requests are already waiting. Please call the clinic instead.",
  BOOKING_REQUEST_DONE: "Someone has already dealt with this request. Refresh the page to see it.",
  INTAKE_FORM_NOT_FOUND: "This form is no longer in use.",
  INTAKE_ALREADY_SENT: "The patient already has this form and has not answered it yet.",
  INTAKE_NOT_OPEN: "This form was already answered, read or withdrawn. Refresh the page to see it.",
  INTAKE_INCOMPLETE: "Some answers are missing or too long. Please check them.",
  INTAKE_CLOSED: "The clinic cannot receive forms right now. Please contact the clinic.",
  UNEXPECTED: "Something went wrong. Please try again.",
} as const;

export type ErrorCode = keyof typeof MESSAGES;

export class AppError extends Error {
  constructor(readonly code: ErrorCode, options?: ErrorOptions) {
    super(MESSAGES[code], options);
    this.name = "AppError";
  }
}

function isErrorCode(value: string): value is ErrorCode {
  return Object.hasOwn(MESSAGES, value);
}

interface DatabaseError {
  code?: string;
  message: string;
}

/** How Supabase's client reports a request that timed out or never connected. */
const NO_ANSWER = /^(?:AbortError|TimeoutError|TypeError|FetchError): /;

/** Database functions raise stable codes as their message; anything else stays internal. */
export function fromDatabaseError(error: DatabaseError): AppError {
  if (isErrorCode(error.message)) return new AppError(error.message, { cause: error });
  if (NO_ANSWER.test(error.message)) return new AppError("UNAVAILABLE", { cause: error });
  if (error.code === "42501") return new AppError("FORBIDDEN", { cause: error });
  return new AppError("UNEXPECTED", { cause: error });
}
