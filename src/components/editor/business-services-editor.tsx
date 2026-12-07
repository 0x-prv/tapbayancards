"use client";
import { ImagePlus, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { isSupportedImageType, isWithinImageLimit, PROFILE_IMAGE_MAX_BYTES } from "@/components/editor/media-validation";
import { moveSectionEntry } from "@/types/profile-sections";
import { ReorderButtons } from "@/components/editor/reorder-buttons";
/* eslint-disable @next/next/no-img-element */ export function BusinessServicesEditor({ name, description, logoUrl, website, services, links, onNameChange, onDescriptionChange, onLogoChange, onLogoFileChange, onWebsiteChange, onServicesChange, onLinksChange }: any) {
    const [logoError, setLogoError] = useState("");
    function selectLogo(event: any) {
        const file = event.target.files?.[0];
        if (!file) return;
        if (!isSupportedImageType(file.type)) {
            setLogoError("Choose a JPG, PNG, or WEBP logo.");
            return;
        }
        if (!isWithinImageLimit(file.size, PROFILE_IMAGE_MAX_BYTES)) {
            setLogoError("Keep the logo under 5 MB.");
            return;
        }
        setLogoError("");
        onLogoChange(URL.createObjectURL(file));
        onLogoFileChange(file);
        event.target.value = "";
    }
    return <div className="space-y-8">
      <section className="space-y-5" aria-labelledby="business-details-heading">
        <div>
          <h3 id="business-details-heading" className="section-title text-text-primary">
            Business details
          </h3>
          <p className="body-text mt-2 text-text-secondary">
            Every field is optional. Leave this section empty for a personal profile.
          </p>
        </div>
        <label className="form-group">
          <span className="form-label">Business or brand name</span>
          <input className="form-input text-[16px]" maxLength={160} value={name} onChange={(event) => onNameChange(event.target.value)} placeholder="Your business name" />
        </label>
        <label className="form-group">
          <span className="form-label">Business description</span>
          <textarea className="form-input min-h-28 resize-y text-[16px]" maxLength={2000} value={description} onChange={(event) => onDescriptionChange(event.target.value)} placeholder="What your business does" />
        </label>
        <div className="flex flex-col gap-4 border-y border-border py-4 sm:flex-row sm:items-center">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-surface-muted">
            {logoUrl ? <img src={logoUrl} alt="Business logo preview" className="h-full w-full object-contain" /> : <ImagePlus aria-hidden="true" className="text-text-muted" size={22} />}
          </div>
          <div className="min-w-0 flex-1">
            <p className="form-label">Business logo 
              <span className="font-normal text-text-muted">(optional)</span>
            </p>
            <p className="mt-1 text-sm text-text-secondary">
              JPG, PNG, or WEBP up to 5 MB. Uploads publish when you save.
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <label className="btn btn-secondary min-h-11 cursor-pointer">
                <ImagePlus aria-hidden="true" size={15} />
                {logoUrl ? "Replace logo" : "Upload logo"}
                <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={selectLogo} />
              </label>
              {logoUrl ? <button type="button" className="btn btn-quiet min-h-11 text-danger" onClick={() => { onLogoChange(undefined); onLogoFileChange(null); setLogoError(""); }}>
                Remove logo
              </button> : null}
            </div>
            {logoError ? <p role="alert" className="mt-2 text-sm font-semibold text-danger">{logoError}</p> : null}
          </div>
        </div>
        <label className="form-group">
          <span className="form-label">Business website</span>
          <input
            className="form-input text-[16px]"
            type="url"
            inputMode="url"
            maxLength={2048}
            value={website}
            onChange={(event) => onWebsiteChange(event.target.value)}
            placeholder="https://example.com"
          />
        </label>
      </section>
      <section className="space-y-4" aria-labelledby="business-services-heading">
        <div>
          <h3 id="business-services-heading" className="section-title text-text-primary">
            Services or products
          </h3>
          <p className="body-text mt-2 text-text-secondary">
            Add up to 30 offerings. Prices are optional and can use your preferred format.
          </p>
        </div>
        {!services.length ? <p className="editor-empty-note">
          No services or products yet. Add one if you want people to see what you offer.
        </p> : null}
        {services.map((service: any, index: any) => <div className="grid gap-3 border-y border-border py-4 sm:grid-cols-2" key={`offering-${index}`}>
          <label className="form-group">
            <span className="form-label">Name 
              <span className="field-requirement">Required</span>
            </span>
            <input className="form-input text-[16px]" maxLength={120} value={service.title} placeholder="e.g. Haircut" onChange={(event) => onServicesChange(services.map((item: any, i: any) => i === index ? { ...item, title: event.target.value } : item))} />
          </label>
          <label className="form-group">
            <span className="form-label">Price (optional)</span>
            <input className="form-input text-[16px]" maxLength={40} value={service.price ?? ""} onChange={(event) => onServicesChange(services.map((item: any, i: any) => i === index ? { ...item, price: event.target.value || undefined } : item))} placeholder="e.g. From ₱500" />
          </label>
          <label className="form-group sm:col-span-2">
            <span className="form-label">Description 
              <span className="field-requirement">Optional</span>
            </span>
            <textarea className="form-input min-h-20 resize-y text-[16px]" maxLength={1000} value={service.description} placeholder="What does this include?" onChange={(event) => onServicesChange(services.map((item: any, i: any) => i === index ? { ...item, description: event.target.value } : item))} />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <ReorderButtons label="offering" onMoveUp={() => onServicesChange(moveSectionEntry(services, index, -1))} onMoveDown={() => onServicesChange(moveSectionEntry(services, index, 1))} moveUpDisabled={index === 0} moveDownDisabled={index === services.length - 1} />
            <button type="button" className="btn btn-quiet min-h-11 justify-self-start text-danger" onClick={() => onServicesChange(services.filter((_: any, i: any) => i !== index))}>
              <Trash2 aria-hidden="true" size={15} /> Remove offering
            </button>
          </div>
        </div>)}
        <button type="button" className="btn btn-outline min-h-11" disabled={services.length >= 30} onClick={() => onServicesChange([ ...services, { title: "", description: "" } ])} >
          <Plus aria-hidden="true" size={16} /> Add a service or product
        </button>
      </section>
      <section className="space-y-4" aria-labelledby="business-links-heading">
        <div>
          <h3 id="business-links-heading" className="section-title text-text-primary">
            Additional business links
          </h3>
          <p className="body-text mt-2 text-text-secondary">
            Add store, booking, or other useful links. Use a full http:// or https:// address.
          </p>
        </div>
        {!links.length ? <p className="editor-empty-note">No extra links yet. Add a shop or booking link if you have one.</p> : null}
        {links.map((link: any, index: any) => <div className="grid gap-3 border-y border-border py-4 sm:grid-cols-2" key={`business-link-${index}`}>
          <label className="form-group">
            <span className="form-label">Link name 
              <span className="field-requirement">Required</span>
            </span>
            <input className="form-input text-[16px]" maxLength={80} value={link.label} onChange={(event) => onLinksChange(links.map((item: any, i: any) => i === index ? { ...item, label: event.target.value } : item))} placeholder="e.g. Online store" />
          </label>
          <label className="form-group">
            <span className="form-label">Web address 
              <span className="field-requirement">Required</span>
            </span>
            <input
              className="form-input text-[16px]"
              type="url"
              inputMode="url"
              maxLength={2048}
              value={link.url}
              onChange={(event) => onLinksChange(links.map((item: any, i: any) => i === index ? { ...item, url: event.target.value } : item))}
              placeholder="https://example.com/store"
            />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <ReorderButtons label="business link" onMoveUp={() => onLinksChange(moveSectionEntry(links, index, -1))} onMoveDown={() => onLinksChange(moveSectionEntry(links, index, 1))} moveUpDisabled={index === 0} moveDownDisabled={index === links.length - 1} />
            <button type="button" className="btn btn-quiet min-h-11 justify-self-start text-danger" onClick={() => onLinksChange(links.filter((_: any, i: any) => i !== index))}>
              <Trash2 aria-hidden="true" size={15} /> Remove link
            </button>
          </div>
        </div>)}
        <button type="button" className="btn btn-outline min-h-11" disabled={links.length >= 20} onClick={() => onLinksChange([ ...links, { label: "", url: "" } ])} >
          <Plus aria-hidden="true" size={16} /> Add a business link
        </button>
      </section>
    </div>;
}
