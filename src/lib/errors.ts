const MESSAGES = {
  UNAUTHENTICATED: "Please sign in to continue.",
  SECOND_STEP_REQUIRED: "Please enter the code from your authenticator app to continue.",
  INVALID_CODE: "That code did not work. Check your phone's clock is set automatically, then try the newest code.",
  TOO_MANY_AUTHENTICATORS: "You have reached the limit. Remove an authenticator you no longer use first.",
  FORBIDDEN: "You do not have permission to do this.",
  VALIDATION: "Please check the highlighted fields.",
  RATE_LIMITED: "Too many attempts. Please wait a few minutes and try again.",
  INVALID_CREDENTIALS: "The email or password is incorrect.",
  EMAIL_NOT_CONFIRMED: "Please confirm your email address first, using the link we sent you.",
  WEAK_PASSWORD: "Please choose a stronger password.",
  CLINIC_CHANGED: "You switched clinics in another tab. Reload this page and try again.",
  CLINIC_READ_ONLY: "This clinic is read-only because its subscription is not active.",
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

/** Database functions raise stable codes as their message; anything else stays internal. */
export function fromDatabaseError(error: DatabaseError): AppError {
  if (isErrorCode(error.message)) return new AppError(error.message, { cause: error });
  if (error.code === "42501") return new AppError("FORBIDDEN", { cause: error });
  return new AppError("UNEXPECTED", { cause: error });
}
