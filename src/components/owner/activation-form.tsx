"use client";
import { AlertCircle, ArrowRight, CircleCheck, Link2, LoaderCircle, PenLine, Share2, ShieldCheck } from "lucide-react";
import { useRef, useState } from "react";
import { getPublicThemeOptions } from "@/lib/themes";
import { SOCIAL_PLATFORMS } from "@/types/social";
import { toProfileDraft } from "@/components/owner/owner-types";
import { canSubmitClaim, validateActivationForm, type ActivationStatus } from "@/components/owner/activation-steps";
import { ProfilePhotoUpload } from "@/components/editor/profile-photo-upload";
import { GoogleLinkButton } from "@/components/owner/google-link-button";
function initialDraft(industry: any) {
    const selected = getPublicThemeOptions().some((option) => option.value === industry) ? industry : "default";
    return toProfileDraft({ slug: "", name: "", title: "", business: "", bio: "", phone: "", email: "", industry: selected, socials: SOCIAL_PLATFORMS.map((platform) => ({ platform, url: "", enabled: false })), portfolio: [] });
}
// One-screen setup. Company, bio, social links, call to action and photo
// shape/fade/framing start on their defaults and are edited later in Manage.
// Pressing "Activate my card" after tapping the physical card is the
// possession confirmation the claim API requires.
export function ActivationForm({ cardId, secret, industry }: any) {
    const errorSummaryRef = useRef<any>(null);
    const submissionLock = useRef(false);
    const [draft, setDraft] = useState(() => initialDraft(industry));
    const [errors, setErrors] = useState<Record<string, any>>({});
    const [status, setStatus] = useState<ActivationStatus>("idle");
    const [statusMessage, setStatusMessage] = useState("");
    const [pendingProfileFile, setPendingProfileFile] = useState<any | undefined>();
    const [completedSlug, setCompletedSlug] = useState<any | undefined>();
    const [completionWarning, setCompletionWarning] = useState("");
    const errorItems = getErrorItems(errors);
    function clearFieldError(field: any) {
        setErrors((current) => {
            const next = { ...current };
            delete next[field];
            return next;
        });
    }
    function updateDraft(field: any, value: any) {
        setDraft((current: any) => ({ ...current, [field]: value }));
        clearFieldError(field);
        setStatusMessage("");
        if (status === "error") setStatus("idle");
    }
    function updateMediaPreview(field: any, value: any) {
        setDraft((current: any) => ({ ...current, [field]: value }));
        setStatusMessage("");
    }
    function focusErrorSummary() {
        window.requestAnimationFrame(() => {
            errorSummaryRef.current?.focus();
        });
    }
    async function submit(event: any) {
        event.preventDefault();
        if (submissionLock.current || !canSubmitClaim(status)) return;
        const nextErrors = validateActivationForm(draft);
        if (Object.keys(nextErrors).length) {
            setErrors(nextErrors);
            setStatusMessage("");
            focusErrorSummary();
            return;
        }
        setErrors({});
        submissionLock.current = true;
        setStatus("submitting");
        setStatusMessage("");
        try {
            const response = await fetch("/api/owner/claim", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({
                    cardId,
                    secret,
                    confirmPossession: true,
                    profile: {
                        name: draft.name,
                        title: draft.title,
                        business: draft.business,
                        bio: draft.bio,
                        industry: draft.industry,
                        profileImageAdjustment: draft.profileImageAdjustment,
                        profilePhotoStyle: draft.profilePhotoStyle,
                        profilePhotoShape: draft.profilePhotoShape,
                        profilePhotoSoftFade: draft.profilePhotoSoftFade,
                        contact: { phone: draft.phone, email: draft.email },
                        cta: null
                    },
                    socialLinks: draft.socials
                })
            });
            const body = await response.json();
            if (!response.ok || !body.success) throw new Error(body.error || "Unable to activate this card.");
            const uploadErrors = [];
            let uploadedProfileImageUrl;
            if (pendingProfileFile) {
                try {
                    const form = new FormData();
                    form.set("file", pendingProfileFile);
                    form.set("kind", "profile");
                    const uploadResponse = await fetch("/api/upload", { method: "POST", credentials: "same-origin", body: form });
                    const uploadBody = await uploadResponse.json().catch(() => null);
                    if (!uploadResponse.ok || !uploadBody?.success) throw new Error(uploadBody?.error || "Unable to save this image.");
                    uploadedProfileImageUrl = uploadBody.imageUrl;
                } catch (error) {
                    uploadErrors.push("profile photo");
                    console.error("Activation media upload failed", error);
                }
            }
            const slug = body.profile?.slug;
            if (!slug) throw new Error("Card activated, but its public profile could not be opened.");
            if (uploadedProfileImageUrl) {
                const saveResponse = await fetch("/api/owner/profile", {
                    method: "PUT",
                    credentials: "same-origin",
                    headers: { "content-type": "application/json" },
                    body: JSON.stringify({
                        cardId,
                        profile: {
                            name: draft.name,
                            title: draft.title,
                            business: draft.business,
                            bio: draft.bio,
                            industry: draft.industry,
                            profileImageUrl: uploadedProfileImageUrl,
                            profileImageAdjustment: draft.profileImageAdjustment,
                            profilePhotoStyle: draft.profilePhotoStyle,
                            profilePhotoShape: draft.profilePhotoShape,
                            profilePhotoSoftFade: draft.profilePhotoSoftFade,
                            contact: { phone: draft.phone, email: draft.email },
                            cta: null,
                            appearanceMode: draft.appearanceMode
                        },
                        socialLinks: draft.socials
                    })
                });
                const saveBody = await saveResponse.json().catch(() => null);
                if (!saveResponse.ok || !saveBody?.success) uploadErrors.push("profile photo settings");
            }
            setStatus("success");
            setCompletionWarning(uploadErrors.length ? `Your card is active, but the ${uploadErrors.join(" and ")} could not be saved. You can add it from Edit My Profile.` : "");
            setCompletedSlug(slug);
        } catch (error) {
            submissionLock.current = false;
            setStatus("error");
            setStatusMessage(error instanceof Error ? error.message : "Unable to activate this card. Try again.");
        }
    }
    if (completedSlug) return <ActivationComplete slug={completedSlug} warning={completionWarning} />;
    return <form noValidate onSubmit={submit} className="pb-8 text-left sm:pb-10">
      <div className="space-y-6">
        {errorItems.length ? <ErrorSummary summaryRef={errorSummaryRef} items={errorItems} /> : null}
        {statusMessage ? <div role={status === "error" ? "alert" : "status"} aria-live="polite" className={`status-message ${status === "error" ? "status-message-error" : "status-message-success"}`}>
          {status === "error" ? <AlertCircle aria-hidden="true" className="mt-0.5 shrink-0" size={18} /> : <CircleCheck aria-hidden="true" className="mt-0.5 shrink-0" size={18} />}
          <p>{statusMessage}</p>
        </div> : null}
        <section aria-labelledby="activation-step-heading">
          <StepHeading title="Start with the basics" description="Only your email is required. You can add your bio, company, social links and more anytime in Edit My Profile." />
          <div className="surface-card mt-6 space-y-5">
            <div className="grid gap-5 sm:grid-cols-2">
              <TextField id="activation-name" label="Full name" value={draft.name} placeholder="Your name" autoComplete="name" optional error={errors.name} onChange={(event: any) => updateDraft("name", event.target.value)} />
              <TextField id="activation-title" label="Profession or job title" value={draft.title} placeholder="What you do" autoComplete="organization-title" optional error={errors.title} onChange={(event: any) => updateDraft("title", event.target.value)} />
            </div>
            <div className="border-t border-border pt-5">
              <ProfilePhotoUpload previewUrl={draft.profileImageUrl} name={draft.name} onChange={(url: any) => updateMediaPreview("profileImageUrl", url)} onFileChange={setPendingProfileFile} adjustment={draft.profileImageAdjustment} shape={draft.profilePhotoShape} softFade={draft.profilePhotoSoftFade} />
            </div>
            <div className="grid gap-5 border-t border-border pt-5 sm:grid-cols-2">
              <TextField id="activation-email" type="email" label="Email address" value={draft.email} placeholder="you@example.com" autoComplete="email" inputMode="email" required error={errors.email} onChange={(event: any) => updateDraft("email", event.target.value)} />
              <TextField id="activation-phone" type="tel" label="Phone number" value={draft.phone} placeholder="Optional phone number" autoComplete="tel" inputMode="tel" optional error={errors.phone} onChange={(event: any) => updateDraft("phone", event.target.value)} />
            </div>
          </div>
          <div className="surface-inset mt-6 flex items-start gap-3 p-4">
            <ShieldCheck aria-hidden="true" className="mt-0.5 shrink-0 text-brand" size={20} />
            <p className="text-sm leading-6 text-text-secondary">
              Tapping your card brought you here, so the card is your proof of possession. Activating claims it for your profile and signs you in on this device.
            </p>
          </div>
        </section>
      </div>
      <div className="bottom-action-bar">
        <div className="mx-auto flex w-full max-w-2xl items-center justify-end gap-3">
          <button type="submit" className="btn btn-primary w-full sm:w-auto sm:min-w-44" disabled={!canSubmitClaim(status)} aria-busy={status === "submitting"}>
            {status === "submitting" ? <LoaderCircle aria-hidden="true" className="animate-spin" size={17} /> : <ShieldCheck aria-hidden="true" size={17} />}
            {status === "submitting" ? "Activating…" : "Activate my card"}
          </button>
        </div>
      </div>
    </form>;
}
function ActivationComplete({ slug, warning }: any) {
    const [shareMessage, setShareMessage] = useState("");
    const publicPath = `/card/${encodeURIComponent(slug)}`;
    async function shareCard() {
        const url = `${window.location.origin}${publicPath}`;
        try {
            if (navigator.share) {
                await navigator.share({ title: "My Tapbayan Card", url });
                setShareMessage("Share sheet opened.");
                return;
            }
            await navigator.clipboard.writeText(url);
            setShareMessage("Public card link copied.");
        } catch  {
            setShareMessage("Sharing was cancelled. You can copy the public card link from the editor.");
        }
    }
    return <section className="mx-auto max-w-2xl pb-10 text-left motion-fade-up" aria-labelledby="activation-complete-heading">
      <div className="surface-card p-5 sm:p-8">
        <div className="flex h-12 w-12 items-center justify-center rounded-full border border-border bg-success-surface text-success">
          <CircleCheck aria-hidden="true" size={24} />
        </div>
        <h2 id="activation-complete-heading" className="page-title mt-5">Your card is ready to share.</h2>
        <p className="body-text mt-4 max-w-[52ch] text-text-secondary">
          Your secure owner session is active on this device. View the public card or finish refining your profile whenever you are ready.
        </p>
        <div className="surface-inset mt-6 flex items-start gap-3 p-4">
          <ShieldCheck aria-hidden="true" className="mt-0.5 shrink-0 text-brand" size={20} />
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-text-primary">Protect access to your card</h3>
            <p className="mt-1 text-sm leading-6 text-text-secondary">
              Connect a verified Google account so you can recover this card later. This is optional; visitors never need to sign in.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <GoogleLinkButton label="Continue with Google" className="btn btn-secondary min-h-11" />
              <a href={publicPath} className="btn btn-quiet min-h-11">Skip for now</a>
            </div>
          </div>
        </div>
        {warning ? <div role="status" className="status-message status-message-warning mt-5">
          <AlertCircle aria-hidden="true" className="mt-0.5 shrink-0" size={18} />
          <p>{warning}</p>
        </div> : null}
        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          <a href={publicPath} target="_blank" rel="noopener noreferrer" className="btn btn-primary min-h-12">
            <ArrowRight aria-hidden="true" size={17} /> View My Card
          </a>
          <a href="/my-card" className="btn btn-outline min-h-12">
            <PenLine aria-hidden="true" size={17} /> Edit My Profile
          </a>
          <button type="button" onClick={() => void shareCard()} className="btn btn-outline min-h-12">
            <Share2 aria-hidden="true" size={17} /> Share My Card
          </button>
        </div>
        <div className="mt-5 flex items-center gap-2 border-t border-border pt-4 text-sm text-text-secondary">
          <Link2 aria-hidden="true" className="shrink-0 text-text-muted" size={15} />
          <span className="break-all">{publicPath}</span>
        </div>
        {shareMessage ? <p role="status" className="mt-3 text-sm font-semibold text-success">{shareMessage}</p> : null}
      </div>
    </section>;
}
function StepHeading({ title, description }: any) {
    return <div>
      <h2 id="activation-step-heading" className="page-title max-w-[18ch]">
        {title}
      </h2>
      <p className="body-text mt-4 max-w-[42rem] text-text-secondary">{description}</p>
    </div>;
}
function TextField({ id, type = "text", label, value, placeholder, autoComplete, inputMode, required = false, optional = false, error, onChange }: any) {
    return <div className="form-group">
      <label htmlFor={id} className="form-label">
        {label}
        {" "}
        {required ? <span className="font-normal text-text-muted">Required</span> : optional ? <span className="font-normal text-text-muted">Optional</span> : null}
      </label>
      <input id={id} type={type} value={value} onChange={onChange} placeholder={placeholder} autoComplete={autoComplete} inputMode={inputMode} aria-required={required} aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-error` : undefined} className="form-input" />
      {error ? <p id={`${id}-error`} className="text-sm font-semibold text-danger">{error}</p> : null}
    </div>;
}
function getErrorItems(errors: any) {
    const fields = [
        ["name", "Full name", "activation-name"],
        ["title", "Profession or job title", "activation-title"],
        ["email", "Email address", "activation-email"],
        ["phone", "Phone number", "activation-phone"]
    ];
    return fields.flatMap(([field, label, id]) => typeof errors[field] === "string" ? [{ id, label, message: errors[field] }] : []);
}
function ErrorSummary({ summaryRef, items }: any) {
    return <div ref={summaryRef} role="alert" tabIndex={-1} aria-labelledby="activation-error-heading" className="status-message status-message-error">
      <AlertCircle aria-hidden="true" className="mt-0.5 shrink-0" size={18} />
      <div>
        <h2 id="activation-error-heading" className="text-sm font-bold">
          Check these details before activating.
        </h2>
        <ul className="mt-2 space-y-1 text-sm">
          {items.map((item: any) => <li key={item.id}>
            <a className="font-semibold underline underline-offset-4" href={`#${item.id}`}>
              {item.label}
              : {item.message}
            </a>
          </li>)}
        </ul>
      </div>
    </div>;
}
