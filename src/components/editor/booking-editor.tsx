"use client";
import { Link2 } from "lucide-react";
export function BookingEditor({ draft, errors, onToggle, onChange }: any) {
    return <section className="space-y-5" aria-labelledby="cta-heading">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 id="cta-heading" className="section-title text-text-primary">Booking consultation</h3>
          <p className="body-text mt-2 max-w-[58ch] text-text-secondary">
            Add a button that takes people to your booking page. The button name and full web address are needed.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={draft.ctaEnabled}
          aria-label={`${draft.ctaEnabled ? "Hide" : "Show"} booking button`}
          onClick={onToggle}
          className={`relative flex h-11 w-14 shrink-0 items-center rounded-full p-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 ${draft.ctaEnabled ? "bg-brand" : "bg-border-strong"}`}
        >
          <span aria-hidden="true" className={`h-9 w-9 rounded-full bg-surface shadow-[var(--shadow-xs)] transition-transform ${draft.ctaEnabled ? "translate-x-3" : "translate-x-0"}`} />
        </button>
      </div>
      {draft.ctaEnabled ? <div className="space-y-5 border-y border-border py-5">
        <div className="form-group">
          <label htmlFor="cta-label" className="form-label">Button name 
            <span className="field-requirement">Required</span>
          </label>
          <input id="cta-label" maxLength={80} value={draft.cta?.label ?? "Book a Consultation"} onChange={(event) => onChange("label", event.target.value)} placeholder="Book a Consultation" aria-invalid={Boolean(errors.ctaLabel)} aria-describedby={errors.ctaLabel ? "cta-label-error" : undefined} className="form-input text-[16px]" />
          {errors.ctaLabel ? <p id="cta-label-error" className="text-sm font-semibold text-danger">{errors.ctaLabel}</p> : null}
        </div>
        <div className="form-group">
          <label htmlFor="cta-url" className="form-label">Booking page address 
            <span className="field-requirement">Required</span>
          </label>
          <div className="flex items-center gap-2 border-b border-border-strong focus-within:border-brand">
            <Link2 aria-hidden="true" className="shrink-0 text-text-muted" size={16} />
            <input
              id="cta-url"
              type="url"
              inputMode="url"
              value={draft.cta?.url ?? ""}
              onChange={(event) => onChange("url", event.target.value)}
              placeholder="https://calendly.com/your-name"
              aria-invalid={Boolean(errors.ctaUrl)}
              aria-describedby={errors.ctaUrl ? "cta-url-error" : undefined}
              className="min-h-12 min-w-0 flex-1 bg-transparent py-2 text-[16px] text-text-primary outline-none placeholder:text-text-muted"
            />
          </div>
          {errors.ctaUrl ? <p id="cta-url-error" className="text-sm font-semibold text-danger">{errors.ctaUrl}</p> : null}
        </div>
      </div> : <p className="border-y border-dashed border-border-strong py-4 text-sm text-text-secondary">
        This button is hidden from your card. Turn it on to add your booking page.
      </p>}
    </section>;
}
