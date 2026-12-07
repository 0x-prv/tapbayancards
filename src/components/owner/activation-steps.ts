import { validateUrl, type FieldErrors, type ProfileDraft } from "./owner-types.ts";
import { validateSocialUrl } from "../../types/social.ts";

export type ActivationStep = 1 | 2 | 3 | 4;
export type ActivationStatus = "idle" | "submitting" | "success" | "error";

export const ACTIVATION_STEPS: ReadonlyArray<{ id: ActivationStep; label: string }> = [
  { id: 1, label: "Possession" },
  { id: 2, label: "Identity" },
  { id: 3, label: "Contact" },
  { id: 4, label: "Review" },
];

export type ActivationFieldErrors = FieldErrors & {
  possession?: string;
  bio?: string;
};

function emailError(value: string): string | undefined {
  if (!value.trim()) return "Email address is required for activation.";
  if (!/^\S+@\S+\.\S+$/.test(value.trim())) return "Enter a valid email address.";
  return undefined;
}

function mergeErrors(...errorSets: ActivationFieldErrors[]): ActivationFieldErrors {
  const merged: ActivationFieldErrors = {};

  for (const errors of errorSets) {
    Object.assign(merged, errors);
    if (errors.socials) merged.socials = { ...merged.socials, ...errors.socials };
  }

  return merged;
}

export function validateActivationStep(
  draft: ProfileDraft,
  confirmed: boolean,
  step: ActivationStep,
): ActivationFieldErrors {
  if (step === 1) {
    return confirmed ? {} : { possession: "Confirm that you have physical possession of this card." };
  }

  if (step === 2) {
    const errors: ActivationFieldErrors = {};
    if (!draft.name.trim()) errors.name = "Add your full name.";
    if (!draft.title.trim()) errors.title = "Add your profession or job title.";
    if (!draft.business.trim()) errors.business = "Add your company or business name.";
    return errors;
  }

  if (step === 3) {
    const errors: ActivationFieldErrors = {};
    const nextEmailError = emailError(draft.email);
    if (nextEmailError) errors.email = nextEmailError;
    if (draft.phone.trim().length > 40) errors.phone = "Keep the phone number to 40 characters or fewer.";

    const socialErrors: Record<string, string> = {};
    draft.socials.forEach((social: any) => {
    if (social.enabled || social.url.trim()) {
        const error = validateSocialUrl(social.platform, social.url);
        if (error) socialErrors[social.platform] = error;
      }
    });
    if (Object.keys(socialErrors).length) errors.socials = socialErrors;

    if (draft.ctaEnabled) {
      if (!draft.cta?.label.trim()) errors.ctaLabel = "Add a label for your call to action.";
      const ctaUrlError = validateUrl(draft.cta?.url ?? "");
      if (ctaUrlError) errors.ctaUrl = ctaUrlError;
    }

    return errors;
  }

  return {};
}

export function validateActivationForm(
  draft: ProfileDraft,
  confirmed: boolean,
): ActivationFieldErrors {
  return mergeErrors(
    validateActivationStep(draft, confirmed, 1),
    validateActivationStep(draft, confirmed, 2),
    validateActivationStep(draft, confirmed, 3),
  );
}

export function getFirstInvalidStep(
  draft: ProfileDraft,
  confirmed: boolean,
): ActivationStep {
  for (const step of [1, 2, 3] as const) {
    if (Object.keys(validateActivationStep(draft, confirmed, step)).length) return step;
  }

  return 4;
}

export function canSubmitClaim(status: ActivationStatus): boolean {
  return status !== "submitting" && status !== "success";
}
