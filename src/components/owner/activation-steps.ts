import type { FieldErrors, ProfileDraft } from "./owner-types.ts";

export type ActivationStatus = "idle" | "submitting" | "success" | "error";

// Setup is one screen: name, profession, photo, email and phone. Everything
// else (company, bio, social links, call to action, photo framing) is added
// later in Manage, which already has every one of those editors.
export type ActivationFieldErrors = FieldErrors;

function emailError(value: string): string | undefined {
  if (!value.trim()) return "Email address is required for activation.";
  if (!/^\S+@\S+\.\S+$/.test(value.trim())) return "Enter a valid email address.";
  return undefined;
}

export function validateActivationForm(draft: ProfileDraft): ActivationFieldErrors {
  // Full name and profession are optional; email is required by the profile schema.
  const errors: ActivationFieldErrors = {};
  const nextEmailError = emailError(draft.email);
  if (nextEmailError) errors.email = nextEmailError;
  if (draft.phone.trim().length > 40) errors.phone = "Keep the phone number to 40 characters or fewer.";
  return errors;
}

export function canSubmitClaim(status: ActivationStatus): boolean {
  return status !== "submitting" && status !== "success";
}
