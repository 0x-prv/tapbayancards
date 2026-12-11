"use client";
import { AlertCircle, ArrowLeft, ArrowRight, Check, CircleCheck, Link2, LoaderCircle, PenLine, Share2, Send, ShieldCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { getPublicThemeOptions } from "@/lib/themes";
import { normalizeSocialUrl, SOCIAL_PLATFORMS, SOCIAL_PLATFORM_META } from "@/types/social";
import { toProfileDraft } from "@/components/owner/owner-types";
import { ACTIVATION_STEPS, canSubmitClaim, getFirstInvalidStep, validateActivationForm, validateActivationStep , type ActivationStatus, type ActivationStep} from "@/components/owner/activation-steps";
import { ProfilePhotoUpload } from "@/components/editor/profile-photo-upload";
import { PhotoAdjustmentEditor } from "@/components/editor/photo-adjustment-editor";
import { GoogleLinkButton } from "@/components/owner/google-link-button";
function initialDraft(industry: any) {
    const selected = getPublicThemeOptions().some((option) => option.value === industry) ? industry : "default";
    return toProfileDraft({ slug: "", name: "", title: "", business: "", bio: "", phone: "", email: "", industry: selected, socials: SOCIAL_PLATFORMS.map((platform) => ({ platform, url: "", enabled: false })), portfolio: [] });
}
export function ActivationForm({ cardId, secret, industry }: any) {
    const headingRef = useRef<any>(null);
    const errorSummaryRef = useRef<any>(null);
    const submissionLock = useRef(false);
    const firstRender = useRef(true);
    const [step, setStep] = useState<ActivationStep>(1);
    const [draft, setDraft] = useState(() => initialDraft(industry));
    const [confirmed, setConfirmed] = useState(false);
    const [errors, setErrors] = useState<Record<string, any>>({});
    const [status, setStatus] = useState<ActivationStatus>("idle");
    const [statusMessage, setStatusMessage] = useState("");
    const [pendingProfileFile, setPendingProfileFile] = useState<any | undefined>();
    const [completedSlug, setCompletedSlug] = useState<any | undefined>();
    const [completionWarning, setCompletionWarning] = useState("");
    useEffect(() => {
        if (firstRender.current) {
            firstRender.current = false;
            return;
        }
        headingRef.current?.focus();
    }, [
        step
    ]);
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
    function updatePhotoAdjustment(value: any) {
        setDraft((current: any) => ({ ...current, profileImageAdjustment: value }));
    }
    function updatePhotoShape(value: any) {
        setDraft((current: any) => ({ ...current, profilePhotoShape: value }));
    }
    function updatePhotoFade(value: any) {
        setDraft((current: any) => ({ ...current, profilePhotoSoftFade: value }));
    }
    function updateSocial(platform: any, changes: any) {
        setDraft((current: any) => ({ ...current, socials: current.socials.map((social: any) => social.platform === platform ? { ...social, ...changes } : social) }));
        setErrors((current) => {
            if (!current.socials?.[platform]) return current;
            const socials = { ...current.socials };
            delete socials[platform];
            return { ...current, socials };
        });
        setStatusMessage("");
    }
    function updateCta(field: any, value: any) {
        setDraft((current: any) => ({ ...current, cta: { label: current.cta?.label ?? "", url: current.cta?.url ?? "", [field]: value } }));
        clearFieldError(field === "label" ? "ctaLabel" : "ctaUrl");
        setStatusMessage("");
    }
    function focusErrorSummary() {
        window.requestAnimationFrame(() => {
            errorSummaryRef.current?.focus();
        });
    }
    function showValidationErrors(nextErrors: any, nextStep: any) {
        setErrors(nextErrors);
        setStatusMessage("");
        setStep(nextStep);
        focusErrorSummary();
    }
    function handleContinue() {
        const nextErrors = validateActivationStep(draft, confirmed, step);
        if (Object.keys(nextErrors).length) {
            showValidationErrors(nextErrors, step);
            return;
        }
        setErrors({});
        setStatusMessage("");
        setStep((current) => Math.min(4, current + 1) as ActivationStep);
    }
    function handleBack() {
        if (step === 1 || status === "submitting") return;
        setErrors({});
        setStatusMessage("");
        setStatus("idle");
        setStep((current) => Math.max(1, current - 1) as ActivationStep);
    }
    async function submit(event: any) {
        event.preventDefault();
        if (step < 4) {
            handleContinue();
            return;
        }
        if (submissionLock.current || !canSubmitClaim(status)) return;
        const nextErrors = validateActivationForm(draft, confirmed);
        if (Object.keys(nextErrors).length) {
            showValidationErrors(nextErrors, getFirstInvalidStep(draft, confirmed));
            return;
        }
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
                        cta: draft.ctaEnabled ? draft.cta : null
                    },
                    socialLinks: draft.socials
                })
            });
            const body = await response.json();
            if (!response.ok || !body.success) throw new Error(body.error || "Unable to activate this card.");
            const uploadErrors = [];
            let uploadedProfileImageUrl;
            const mediaUploads = [
                pendingProfileFile ? { file: pendingProfileFile, kind: "profile" } : null
            ].filter((item) => Boolean(item));
            for (const media of mediaUploads){
                if (!media) continue;
                try {
                    const form = new FormData();
                    form.set("file", media.file);
                    form.set("kind", media.kind);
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
                            cta: draft.ctaEnabled ? draft.cta : null,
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
      <Progress step={step} />
      <div className="mt-7 space-y-6 sm:mt-8">
        {errorItems.length ? <ErrorSummary summaryRef={errorSummaryRef} items={errorItems} /> : null}
        {statusMessage ? <div role={status === "error" ? "alert" : "status"} aria-live="polite" className={`status-message ${status === "error" ? "status-message-error" : "status-message-success"}`}>
          {status === "error" ? <AlertCircle aria-hidden="true" className="mt-0.5 shrink-0" size={18} /> : <CircleCheck aria-hidden="true" className="mt-0.5 shrink-0" size={18} />}
          <p>{statusMessage}</p>
        </div> : null}
        {step === 1 ? <PossessionStep headingRef={headingRef} confirmed={confirmed} error={errors.possession} onChange={(value: any) => { setConfirmed(value); if (value) clearFieldError("possession"); }} /> : null}
        {step === 2 ? <IdentityStep
          headingRef={headingRef}
          draft={draft}
          errors={errors}
          onChange={updateDraft}
          onMediaPreviewChange={updateMediaPreview}
          onProfileFileChange={setPendingProfileFile}
          onPhotoAdjustmentChange={updatePhotoAdjustment}
          onPhotoShapeChange={updatePhotoShape}
          onPhotoFadeChange={updatePhotoFade}
        /> : null}
        {step === 3 ? <ContactStep headingRef={headingRef} draft={draft} errors={errors} onChange={updateDraft} onSocialChange={updateSocial} onCtaChange={updateCta} onCtaToggle={(enabled: any) => { setDraft((current: any) => ({ ...current, ctaEnabled: enabled })); if (!enabled) { clearFieldError("ctaLabel"); clearFieldError("ctaUrl"); } setStatusMessage(""); }} /> : null}
        {step === 4 ? <ReviewStep headingRef={headingRef} draft={draft} confirmed={confirmed} /> : null}
      </div>
      <div className="bottom-action-bar">
        <div className="mx-auto flex w-full max-w-2xl items-center justify-between gap-3">
          <button type="button" className="btn btn-quiet min-w-24" onClick={handleBack} disabled={step === 1 || status === "submitting"}>
            <ArrowLeft aria-hidden="true" size={17} />
            Back
          </button>
          {step < 4 ? <button type="button" className="btn btn-primary min-w-32" onClick={handleContinue}>
            Continue
            <ArrowRight aria-hidden="true" size={17} />
          </button> : <button type="submit" className="btn btn-primary min-w-44" disabled={!canSubmitClaim(status)} aria-busy={status === "submitting"}>
            {status === "submitting" ? <LoaderCircle aria-hidden="true" className="animate-spin" size={17} /> : <ShieldCheck aria-hidden="true" size={17} />}
            {status === "submitting" ? "Activating…" : "Activate my card"}
          </button>}
        </div>
      </div>
    </form>;
}
function Progress({ step }: any) {
    return <nav aria-label="Activation progress" className="surface-card border-brand/15 bg-white/90 p-4 sm:p-5">
      <ol className="grid grid-cols-4 gap-2">
        {ACTIVATION_STEPS.map((item) => {
                    const complete = item.id < step;
                    const current = item.id === step;
                    return <li aria-current={current ? "step" : undefined} className="min-w-0" key={item.id}>
          <div className="flex items-center gap-2">
            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-xs font-bold shadow-[var(--shadow-xs)] ${complete ? "border-brand bg-brand text-white" : current ? "border-gold bg-gold-soft text-gold-ink" : "border-border-strong bg-surface text-text-muted"}`}>
              {complete ? <Check aria-hidden="true" size={15} strokeWidth={2.5} /> : item.id}
            </span>
            <span className={`hidden truncate text-xs font-bold sm:inline ${current ? "text-text-primary" : "text-text-muted"}`}>
              {item.label}
            </span>
          </div>
          <div className={`mt-3 h-1 rounded-full ${item.id < step ? "bg-brand" : item.id === step ? "bg-gold" : "bg-border"}`} aria-hidden="true" />
        </li>;
                })}
      </ol>
      <div className="mt-3 flex items-center justify-between gap-3 text-xs font-semibold text-text-muted">
        <p>
          Step {step}
           of {ACTIVATION_STEPS.length}
        </p>
        <p className="hidden text-right sm:block">Your card, your introduction.</p>
      </div>
    </nav>;
}
function PossessionStep({ headingRef, confirmed, error, onChange }: any) {
    return <section aria-labelledby="activation-step-heading">
      <StepHeading headingRef={headingRef} title="Claim your Tapbayan Card" description="The NFC link brought you here because you have the physical card in hand." />
      <div className="surface-inset mt-6 flex items-start gap-3 p-4">
        <ShieldCheck aria-hidden="true" className="mt-0.5 shrink-0 text-brand" size={20} />
        <div>
          <p className="text-sm font-bold text-text-primary">Your card is the proof of possession.</p>
          <p className="mt-1 text-sm leading-6 text-text-secondary">
            This one-time claim creates your secure owner session. The activation link is not your future editing credential.
          </p>
        </div>
      </div>
      <label htmlFor="activation-possession" className={`mt-6 flex min-h-16 items-start gap-3 border p-4 transition ${error ? "border-danger bg-danger-surface" : confirmed ? "border-brand bg-brand-soft" : "border-border bg-surface"}`}>
        <input id="activation-possession" type="checkbox" checked={confirmed} onChange={(event) => onChange(event.target.checked)} aria-invalid={Boolean(error)} aria-describedby={error ? "activation-possession-error" : undefined} className="mt-1 h-5 w-5 shrink-0 accent-brand" />
        <span className="text-sm font-semibold leading-6 text-text-primary">
          I have physical possession of this NFC card and want to claim it for my profile.
        </span>
      </label>
      {error ? <p id="activation-possession-error" className="mt-2 text-sm font-semibold text-danger">{error}</p> : null}
    </section>;
}
function IdentityStep({ headingRef, draft, errors, onChange, onMediaPreviewChange, onProfileFileChange, onPhotoAdjustmentChange, onPhotoShapeChange, onPhotoFadeChange }: any) {
    return <section aria-labelledby="activation-step-heading">
      <StepHeading headingRef={headingRef} title="Start with the essentials" description="These details make the first view of your profile clear and recognizable." />
      <div className="surface-card mt-6 space-y-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField id="activation-name" label="Full name" value={draft.name} placeholder="Your name" autoComplete="name" optional error={errors.name} onChange={(event: any) => onChange("name", event.target.value)} />
          <TextField id="activation-title" label="Profession or job title" value={draft.title} placeholder="What you do" autoComplete="organization-title" optional error={errors.title} onChange={(event: any) => onChange("title", event.target.value)} />
        </div>
        <TextField id="activation-business" label="Company or business" value={draft.business} placeholder="Where you work" autoComplete="organization" optional error={errors.business} onChange={(event: any) => onChange("business", event.target.value)} />
        <div className="form-group">
          <label htmlFor="activation-bio" className="form-label">Short bio 
            <span className="font-normal text-text-muted">Optional</span>
          </label>
          <textarea id="activation-bio" value={draft.bio} onChange={(event) => onChange("bio", event.target.value)} placeholder="A sentence about what you do." maxLength={240} rows={4} className="form-input min-h-28 resize-y" />
          <p className="text-right text-xs text-text-muted">
            {draft.bio.length}
            /240
          </p>
        </div>
        <div className="border-t border-border pt-6">
          <ProfilePhotoUpload previewUrl={draft.profileImageUrl} name={draft.name} onChange={(url: any) => onMediaPreviewChange("profileImageUrl", url)} onFileChange={onProfileFileChange} adjustment={draft.profileImageAdjustment} shape={draft.profilePhotoShape} softFade={draft.profilePhotoSoftFade} />
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <fieldset>
              <legend className="form-label">Photo shape</legend>
              <div className="mt-2 flex gap-2">
                {[
                                                    "square",
                                                    "circle"
                                                ].map((shape) => <button type="button" aria-pressed={draft.profilePhotoShape === shape} onClick={() => onPhotoShapeChange(shape)} className={`btn min-h-11 flex-1 border ${draft.profilePhotoShape === shape ? "border-brand bg-brand text-white" : "border-border bg-surface text-text-secondary"}`} key={shape}>
                  {shape === "square" ? "Square" : "Circle"}
                </button>)}
              </div>
            </fieldset>
            <label className="flex min-h-11 items-center justify-between gap-2">
              <span className="form-label">Soft Fade</span>
              <span className="flex items-center gap-2 text-sm font-semibold">
                <input type="checkbox" checked={draft.profilePhotoSoftFade} onChange={(event) => onPhotoFadeChange(event.target.checked)} className="h-5 w-5 accent-brand" />
                {draft.profilePhotoSoftFade ? "On" : "Off"}
              </span>
            </label>
          </div>
          {draft.profileImageUrl ? <div className="mt-4">
            <PhotoAdjustmentEditor label="Profile photo framing" source={draft.profileImageUrl} shape={draft.profilePhotoShape} softFade={draft.profilePhotoSoftFade} value={draft.profileImageAdjustment} onChange={onPhotoAdjustmentChange} />
          </div> : null}
        </div>
      </div>
    </section>;
}
function ContactStep({ headingRef, draft, errors, onChange, onSocialChange, onCtaChange, onCtaToggle }: any) {
    return <section aria-labelledby="activation-step-heading">
      <StepHeading headingRef={headingRef} title="Choose how people can reach you" description="Add only the contact paths you want to share on your public card." />
      <div className="surface-card mt-6 space-y-8">
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField id="activation-phone" type="tel" label="Phone number" value={draft.phone} placeholder="Optional phone number" autoComplete="tel" inputMode="tel" optional error={errors.phone} onChange={(event: any) => onChange("phone", event.target.value)} />
          <TextField id="activation-email" type="email" label="Email address" value={draft.email} placeholder="you@example.com" autoComplete="email" inputMode="email" required error={errors.email} onChange={(event: any) => onChange("email", event.target.value)} />
        </div>
        <p className="-mt-4 text-sm leading-6 text-text-secondary">
          Email is required by the current activation model. Phone number and the links below are optional.
        </p>
        <fieldset className="space-y-4">
          <legend className="section-title">Social links 
            <span className="text-sm font-normal text-text-muted">Optional</span>
          </legend>
          <p className="text-sm leading-6 text-text-secondary">
            Turn on a link only when you want it visible on your public card.
          </p>
          <div className="space-y-3">
            {draft.socials.map((social: any) => {
                                    const meta = SOCIAL_PLATFORM_META[social.platform as keyof typeof SOCIAL_PLATFORM_META];
                                    const error = errors.socials?.[social.platform];
                                    return <div className={`border p-4 transition ${social.enabled ? "border-brand bg-brand-soft" : "border-border bg-surface"}`} key={social.platform}>
              <div className="flex min-h-11 items-center justify-between gap-4">
                <div className="min-w-0">
                  <label htmlFor={`activation-social-toggle-${social.platform}`} className="flex min-h-11 flex-1 items-center text-sm font-bold text-text-primary">
                    {meta.label}
                  </label>
                  <p className="mt-0.5 text-xs text-text-muted">
                    {social.enabled ? "Visible on your card" : "Not added"}
                  </p>
                </div>
                <input id={`activation-social-toggle-${social.platform}`} type="checkbox" checked={social.enabled} onChange={(event) => onSocialChange(social.platform, { enabled: event.target.checked })} className="h-5 w-5 shrink-0 accent-brand" aria-controls={social.enabled ? `activation-social-${social.platform}` : undefined} />
              </div>
              {social.enabled ? <div className="mt-4 form-group">
                <label htmlFor={`activation-social-${social.platform}`} className="form-label">
                  {meta.label}
                  {" URL "}
                  <span className="font-normal text-text-muted">Required when enabled</span>
                </label>
                <div className="flex min-h-12 items-center gap-2 rounded-tap-md border border-border-strong bg-surface px-3 focus-within:border-focus focus-within:ring-4 focus-within:ring-brand/10">
                  <Send aria-hidden="true" className="shrink-0 text-text-muted" size={15} />
                  <input
                    id={`activation-social-${social.platform}`}
                    type="text"
                    inputMode="url"
                    value={social.url}
                    onChange={(event) => onSocialChange(social.platform, { url: event.target.value })}
                    onBlur={(event) => {
                                                                    const normalized = normalizeSocialUrl(social.platform, event.currentTarget.value);
                                                                    if (normalized) onSocialChange(social.platform, { url: normalized });
                                                                }}
                    placeholder={meta.placeholder}
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? `activation-social-${social.platform}-error` : undefined}
                    className="min-h-11 min-w-0 flex-1 bg-transparent text-[16px] text-text-primary outline-none placeholder:text-text-muted"
                  />
                </div>
                {error ? <p id={`activation-social-${social.platform}-error`} className="text-sm font-semibold text-danger">
                  {error}
                </p> : null}
              </div> : null}
            </div>;
                                })}
          </div>
        </fieldset>
        <fieldset className="space-y-4 border-t border-border pt-6">
          <legend className="section-title">Custom call to action 
            <span className="text-sm font-normal text-text-muted">Optional</span>
          </legend>
          <label htmlFor="activation-cta-enabled" className="flex min-h-12 items-start gap-3 text-sm font-semibold leading-6 text-text-primary">
            <input id="activation-cta-enabled" type="checkbox" checked={draft.ctaEnabled} onChange={(event) => onCtaToggle(event.target.checked)} className="mt-1 h-5 w-5 shrink-0 accent-brand" />
            Show one clear next step on my public card.
          </label>
          {draft.ctaEnabled ? <div className="surface-inset space-y-4 p-4">
            <TextField id="activation-cta-label" label="Button label" value={draft.cta?.label ?? ""} placeholder="e.g. Book a consultation" required error={errors.ctaLabel} onChange={(event: any) => onCtaChange("label", event.target.value)} />
            <div className="form-group">
              <label htmlFor="activation-cta-url" className="form-label">Destination URL 
                <span className="font-normal text-text-muted">Required when enabled</span>
              </label>
              <div className="flex min-h-12 items-center gap-2 rounded-tap-md border border-border-strong bg-surface px-3 focus-within:border-focus focus-within:ring-4 focus-within:ring-brand/10">
                <Link2 aria-hidden="true" className="shrink-0 text-text-muted" size={16} />
                <input
                  id="activation-cta-url"
                  type="url"
                  inputMode="url"
                  value={draft.cta?.url ?? ""}
                  onChange={(event) => onCtaChange("url", event.target.value)}
                  placeholder="https://example.com/book"
                  aria-invalid={Boolean(errors.ctaUrl)}
                  aria-describedby={errors.ctaUrl ? "activation-cta-url-error" : undefined}
                  className="min-h-11 min-w-0 flex-1 bg-transparent text-[16px] text-text-primary outline-none placeholder:text-text-muted"
                />
              </div>
              {errors.ctaUrl ? <p id="activation-cta-url-error" className="text-sm font-semibold text-danger">
                {errors.ctaUrl}
              </p> : null}
            </div>
          </div> : null}
        </fieldset>
      </div>
    </section>;
}
function ReviewStep({ headingRef, draft, confirmed }: any) {
    const enabledSocials = draft.socials.filter((social: any) => social.enabled).map((social: any) => SOCIAL_PLATFORM_META[social.platform as keyof typeof SOCIAL_PLATFORM_META].label);
    return <section aria-labelledby="activation-step-heading">
      <StepHeading headingRef={headingRef} title="Review before you activate" description="Make sure the details below are ready to become your public profile." />
      <div className="surface-card mt-6 divide-y divide-border">
        <ReviewGroup title="Identity">
          <ReviewRow label="Profile photo" value={draft.profileImageUrl ? "Ready to upload" : "Not added"} muted={!draft.profileImageUrl} />
          <ReviewRow label="Name" value={draft.name} />
          <ReviewRow label="Profession" value={draft.title} />
          <ReviewRow label="Company" value={draft.business} />
          {draft.bio ? <ReviewRow label="Bio" value={draft.bio} /> : <ReviewRow label="Bio" value="Not added" muted />}
        </ReviewGroup>
        <ReviewGroup title="Contact">
          <ReviewRow label="Email" value={draft.email} />
          <ReviewRow label="Phone" value={draft.phone || "Not added"} muted={!draft.phone} />
          <ReviewRow label="Social links" value={enabledSocials.length ? enabledSocials.join(", ") : "None added"} muted={!enabledSocials.length} />
          <ReviewRow label="Call to action" value={draft.ctaEnabled && draft.cta?.label ? draft.cta.label : "Not added"} muted={!draft.ctaEnabled || !draft.cta?.label} />
        </ReviewGroup>
        <div className="flex items-start gap-3 pt-5 text-sm leading-6 text-text-secondary">
          <CircleCheck aria-hidden="true" className={confirmed ? "mt-0.5 shrink-0 text-success" : "mt-0.5 shrink-0 text-danger"} size={18} />
          <p>
            {confirmed ? "You confirmed that you have physical possession of this card." : "Go back to confirm that you have physical possession of this card."}
          </p>
        </div>
      </div>
    </section>;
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
function ReviewGroup({ title, children }: any) {
    return <div className="pb-5">
      <h3 className="text-sm font-bold text-text-primary">{title}</h3>
      <dl className="mt-4 space-y-3">{children}</dl>
    </div>;
}
function ReviewRow({ label, value, muted = false }: any) {
    return <div className="grid gap-1 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-4">
      <dt className="text-sm font-semibold text-text-muted">{label}</dt>
      <dd className={`min-w-0 break-words text-sm leading-6 ${muted ? "text-text-muted" : "text-text-primary"}`}>
        {value}
      </dd>
    </div>;
}
function StepHeading({ headingRef, title, description }: any) {
    return <div>
      <h2 ref={headingRef} id="activation-step-heading" tabIndex={-1} className="page-title max-w-[18ch] focus:outline-none">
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
    const items: any[] = [];
    const fields = [
        [
            "possession",
            "Possession confirmation",
            "activation-possession"
        ],
        [
            "name",
            "Full name",
            "activation-name"
        ],
        [
            "title",
            "Profession or job title",
            "activation-title"
        ],
        [
            "business",
            "Company or business",
            "activation-business"
        ],
        [
            "phone",
            "Phone number",
            "activation-phone"
        ],
        [
            "email",
            "Email address",
            "activation-email"
        ],
        [
            "ctaLabel",
            "Call-to-action label",
            "activation-cta-label"
        ],
        [
            "ctaUrl",
            "Call-to-action URL",
            "activation-cta-url"
        ]
    ];
    fields.forEach(([field, label, id]) => {
        const message = errors[field];
        if (typeof message === "string") items.push({ id, label, message });
    });
    Object.entries(errors.socials ?? {}).forEach(([platform, message]) => {
        items.push({
            id: `activation-social-${platform}`,
            label: `${SOCIAL_PLATFORM_META[platform as keyof typeof SOCIAL_PLATFORM_META]?.label ?? platform} URL`,
            message
        });
    });
    return items;
}
function ErrorSummary({ summaryRef, items }: any) {
    return <div ref={summaryRef} role="alert" tabIndex={-1} aria-labelledby="activation-error-heading" className="status-message status-message-error">
      <AlertCircle aria-hidden="true" className="mt-0.5 shrink-0" size={18} />
      <div>
        <h2 id="activation-error-heading" className="text-sm font-bold">
          There is a problem with this step.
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
