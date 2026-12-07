"use client";
/* Local image selections are previewed with object URLs until the owner saves. */ /* eslint-disable @next/next/no-img-element */ import { ArrowDown, ArrowUp, Check, ImagePlus, Star, Trash2, UploadCloud } from "lucide-react";
import { useState } from "react";
import { isSupportedImageType, isWithinImageLimit, PORTFOLIO_IMAGE_MAX_BYTES } from "@/components/editor/media-validation";
import { PhotoAdjustmentEditor } from "@/components/editor/photo-adjustment-editor";
import { imageAdjustmentStyle } from "@/lib/image-adjustment-style";
import { DEFAULT_IMAGE_ADJUSTMENT } from "@/types/image-adjustment";
import { createDraftPortfolioImageId, PORTFOLIO_MAX_IMAGES_PER_PROJECT } from "@/types/portfolio";
const emptyProject = { title: "", category: "General", description: "", projectDate: "", externalUrl: "", featured: false };
export function PortfolioEditor({ items, newProject, newFiles, newPreviews, adding, onNewProjectChange, onNewFilesChange, onToggleAdding, onAddProject, onUpdateProject, onRemoveProject, onAddImages, onRemoveImage, onReplaceImage, onAdjustImage, onMoveProject }: any) {
    const [error, setError] = useState<any | undefined>();
    function validateFiles(files: any, available = PORTFOLIO_MAX_IMAGES_PER_PROJECT) {
        const accepted = files.filter((file: any) => isSupportedImageType(file.type) && isWithinImageLimit(file.size, PORTFOLIO_IMAGE_MAX_BYTES));
        if (accepted.length !== files.length) setError("Only JPG, PNG, or WEBP images up to 8 MB each are supported.");
        if (accepted.length > available) setError(`Each project can have up to ${PORTFOLIO_MAX_IMAGES_PER_PROJECT} images.`);
        return accepted.slice(0, available);
    }
    function selectNewFiles(event: any) {
        const files = validateFiles(Array.from(event.target.files ?? []));
        onNewFilesChange(files);
        event.target.value = "";
    }
    function selectProjectFiles(event: any, project: any) {
        const available = PORTFOLIO_MAX_IMAGES_PER_PROJECT - (project.images?.length ?? (project.imageUrl ? 1 : 0));
        const files = validateFiles(Array.from(event.target.files ?? []), Math.max(0, available));
        if (files.length) onAddImages(project.id, files);
        event.target.value = "";
    }
    function submitNewProject() {
        if (!newProject.title.trim()) {
            setError("Add a project title before creating the project.");
            return;
        }
        setError(undefined);
        const id = `draft-project-${crypto.randomUUID()}`;
        const project = {
            id,
            title: newProject.title.trim(),
            category: newProject.category.trim() || "General",
            description: newProject.description.trim(),
            projectDate: newProject.projectDate || undefined,
            externalUrl: newProject.externalUrl.trim() || undefined,
            featured: newProject.featured,
            sortOrder: items.length,
            images: newFiles.map((file: any, index: any) => ({ id: createDraftPortfolioImageId(), imageUrl: URL.createObjectURL(file), alt: newProject.title.trim(), sortOrder: index, adjustment: { ...DEFAULT_IMAGE_ADJUSTMENT } }))
        };
        onAddProject(project, newFiles);
    }
    return <section className="space-y-6" aria-labelledby="portfolio-heading">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 id="portfolio-heading" className="section-title text-text-primary">Projects and work</h3>
          <p className="body-text mt-2 max-w-[58ch] text-text-secondary">
            Share a project, job, award, or other work you are proud of. You can add up to {PORTFOLIO_MAX_IMAGES_PER_PROJECT}
            {" pictures to each item."}
          </p>
        </div>
        <button type="button" onClick={() => { onToggleAdding(); setError(undefined); }} className="btn btn-primary min-h-11 shrink-0">
          <ImagePlus aria-hidden="true" size={16} />
          {" "}
          {adding ? "Close form" : "Add a project"}
        </button>
      </div>
      <p className="rounded-tap-md border border-gold/30 bg-gold-soft px-4 py-3 text-sm leading-6 text-gold-ink">
        Use JPG, PNG, or WEBP pictures up to 8 MB each. You can add up to 8 pictures to each project and 30 projects total.
      </p>
      {adding ? <ProjectForm value={newProject} files={newFiles} previews={newPreviews} onChange={(changes: any) => onNewProjectChange({ ...newProject, ...changes })} onFiles={selectNewFiles} onSubmit={submitNewProject} submitLabel="Add project" /> : null}
      {items.length ? <div className="space-y-5">
        {items.map((item: any, index: any) => <ProjectEditorCard item={item} index={index} total={items.length} onUpdate={onUpdateProject} onRemove={onRemoveProject} onAddImages={selectProjectFiles} onRemoveImage={onRemoveImage} onReplaceImage={onReplaceImage} onAdjustImage={onAdjustImage} onMove={onMoveProject} key={item.id} />)}
      </div> : <div className="rounded-tap-lg border border-dashed border-border-strong bg-surface-muted px-5 py-8 text-center">
        <h4 className="font-display text-lg font-extrabold text-text-primary">No projects yet</h4>
        <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-text-secondary">
          Choose “Add a project” to share your work. A name is needed; pictures and other details are optional.
        </p>
      </div>}
      {error ? <p role="alert" className="text-sm font-semibold text-danger">{error}</p> : null}
    </section>;
}
function ProjectForm({ value, files, previews, onChange, onFiles, onSubmit, submitLabel }: any) {
    return <div className="rounded-tap-lg border border-gold/40 bg-surface p-4 shadow-[var(--shadow-sm)] sm:p-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="new-project-title" label="Work or highlight title" value={value.title} placeholder="e.g. Riverside Identity" required onChange={(event: any) => onChange({ title: event.target.value })} />
        <Field id="new-project-category" label="Category or type" value={value.category} placeholder="Project, achievement, milestone" onChange={(event: any) => onChange({ category: event.target.value })} />
        <Field id="new-project-date" label="Date" type="date" value={value.projectDate} onChange={(event: any) => onChange({ projectDate: event.target.value })} />
        <Field
          id="new-project-url"
          label="Related link"
          type="url"
          value={value.externalUrl}
          placeholder="https://example.com"
          onChange={(event: any) => onChange({ externalUrl: event.target.value })}
        />
      </div>
      <label htmlFor="new-project-description" className="form-label mt-5">Description</label>
      <textarea id="new-project-description" rows={4} maxLength={1200} value={value.description} onChange={(event) => onChange({ description: event.target.value })} placeholder="What was the challenge, contribution, or result?" className="form-input mt-2 text-[16px]" />
      <label className="mt-4 flex min-h-11 cursor-pointer items-center gap-3 text-sm font-bold text-text-primary">
        <input type="checkbox" checked={value.featured} onChange={(event) => onChange({ featured: event.target.checked })} className="h-5 w-5 accent-brand" />
        Feature this item publicly
      </label>
      {previews.length ? <div className="mt-5 grid grid-cols-3 gap-2" aria-label="New project image previews">
        {previews.map((preview: any, index: any) => <img src={preview} alt={`${files[index]?.name || "Project"} preview`} width={240} height={180} className="aspect-[4/3] rounded-tap-sm object-cover" key={preview} />)}
      </div> : null}
      <div className="mt-5 flex flex-col gap-4 border-t border-border pt-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="form-label">Project images</span>
          <label className="btn btn-secondary mt-2 min-h-11 cursor-pointer">
            <ImagePlus aria-hidden="true" size={16} />
            {" "}
            {files.length ? `${files.length} selected` : "Choose images"}
            <input type="file" multiple accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={onFiles} />
          </label>
        </div>
        <button type="button" onClick={onSubmit} className="btn btn-primary min-h-11">
          <Check aria-hidden="true" size={16} />
          {submitLabel}
        </button>
      </div>
    </div>;
}
function ProjectEditorCard({ item, index, total, onUpdate, onRemove, onAddImages, onRemoveImage, onReplaceImage, onAdjustImage, onMove }: any) {
    const [adjustingImageId, setAdjustingImageId] = useState<any>(null);
    const images = item.images ?? (item.imageUrl ? [
        {
            id: `${item.id}-primary`,
            imageUrl: item.imageUrl,
            alt: item.alt,
            sortOrder: 0
        }
    ] : []);
    return <article className="min-w-0 rounded-tap-lg border border-border bg-surface shadow-[var(--shadow-xs)]">
      <div className="flex flex-col gap-3 border-b border-border bg-surface-muted px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-extrabold text-white">
            {index + 1}
          </span>
          <div className="min-w-0">
            <p className="truncate font-display text-lg font-extrabold text-text-primary">
              {item.title || "Untitled project"}
            </p>
            <p className="mt-0.5 text-sm text-text-secondary">
              {item.category || "General"}
               · {images.length}
              {" "}
              {images.length === 1 ? "image" : "images"}
            </p>
          </div>
          {item.featured ? <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-gold-soft px-2.5 py-1 text-xs font-bold text-gold-ink">
            <Star aria-hidden="true" size={12} fill="currentColor" /> Featured
          </span> : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => onMove(item.id, -1)} disabled={index === 0} className="btn btn-quiet min-h-11 px-3" aria-label={`Move ${item.title} up`}>
            <ArrowUp aria-hidden="true" size={15} />
          </button>
          <button type="button" onClick={() => onMove(item.id, 1)} disabled={index === total - 1} className="btn btn-quiet min-h-11 px-3" aria-label={`Move ${item.title} down`}>
            <ArrowDown aria-hidden="true" size={15} />
          </button>
          <button type="button" onClick={() => { if (window.confirm(`Delete “${item.title}” and all of its images?`)) onRemove(item.id); }} className="btn btn-quiet min-h-11 px-3 text-danger hover:bg-danger-surface">
            <Trash2 aria-hidden="true" size={15} />
            <span className="hidden sm:inline">Delete</span>
          </button>
        </div>
      </div>
      <div className="space-y-5 p-4 sm:p-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field id={`project-${item.id}-title`} label="Work or highlight title" value={item.title} placeholder="Work or highlight title" required onChange={(event: any) => onUpdate(item.id, { title: event.target.value })} />
          <Field id={`project-${item.id}-category`} label="Category or type" value={item.category ?? ""} placeholder="Project, achievement, milestone" onChange={(event: any) => onUpdate(item.id, { category: event.target.value })} />
          <Field id={`project-${item.id}-date`} label="Date" type="date" value={item.projectDate ?? ""} onChange={(event: any) => onUpdate(item.id, { projectDate: event.target.value })} />
          <Field
            id={`project-${item.id}-url`}
            label="Related link"
            type="url"
            value={item.externalUrl ?? ""}
            placeholder="https://example.com"
            onChange={(event: any) => onUpdate(item.id, { externalUrl: event.target.value })}
          />
        </div>
        <div>
          <label htmlFor={`project-${item.id}-description`} className="form-label">Description</label>
          <textarea id={`project-${item.id}-description`} rows={4} maxLength={1200} value={item.description ?? ""} onChange={(event) => onUpdate(item.id, { description: event.target.value })} placeholder="Describe the project, contribution, or result." className="form-input mt-2 text-[16px]" />
        </div>
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-bold text-text-primary">
          <input type="checkbox" checked={Boolean(item.featured)} onChange={(event) => onUpdate(item.id, { featured: event.target.checked })} className="h-5 w-5 accent-brand" />
          Feature this item publicly
        </label>
        <div>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h5 className="font-display text-base font-extrabold text-text-primary">Project images</h5>
              <p className="mt-1 text-sm text-text-secondary">
                Replace, crop, or remove images before saving.
              </p>
            </div>
            {images.length < PORTFOLIO_MAX_IMAGES_PER_PROJECT ? <label className="btn btn-secondary min-h-11 cursor-pointer">
              <ImagePlus aria-hidden="true" size={15} /> Add images
              <input type="file" multiple accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(event) => onAddImages(event, item)} />
            </label> : null}
          </div>
          {images.length ? <div className="mt-4 grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-3">
            {images.map((image: any) => <ImageEditor projectId={item.id} image={image} adjusting={adjustingImageId === image.id} onToggleAdjust={() => setAdjustingImageId((current: any) => current === image.id ? null : image.id)} onRemove={onRemoveImage} onReplace={onReplaceImage} onAdjust={onAdjustImage} key={image.id} />)}
          </div> : <div className="mt-4 rounded-tap-md border border-dashed border-border-strong bg-surface-muted px-4 py-8 text-center text-sm text-text-secondary">
            No project images yet. Add at least one for the best public presentation.
          </div>}
          {adjustingImageId ? <div className="project-crop-editor-row">
            {images.filter((image: any) => image.id === adjustingImageId && image.imageUrl).map((image: any) => <PhotoAdjustmentEditor label="Photo framing" source={image.imageUrl} value={image.adjustment} onChange={(adjustment: any) => onAdjustImage(item.id, image.id, adjustment)} onClose={() => setAdjustingImageId(null)} key={image.id} />)}
          </div> : null}
        </div>
      </div>
    </article>;
}
function ImageEditor({ projectId, image, adjusting, onToggleAdjust, onRemove, onReplace }: any) {
    return <figure className="min-w-0 rounded-tap-md border border-border bg-surface">
      <div className="aspect-[16/10] overflow-hidden rounded-tap-md bg-surface-muted">
        {image.imageUrl ? <img src={image.imageUrl} alt={image.alt ?? "Project preview"} width={640} height={400} className="h-full w-full object-cover" style={imageAdjustmentStyle(image.adjustment)} /> : <div className="flex h-full items-center justify-center text-brand">
          <UploadCloud aria-hidden="true" size={22} />
        </div>}
      </div>
      <figcaption className="flex min-h-14 min-w-0 flex-wrap items-center justify-between gap-1 border-t border-border px-2 py-1">
        <button type="button" onClick={onToggleAdjust} aria-expanded={adjusting} className="btn btn-quiet min-h-11 min-w-0 px-2 text-xs font-bold text-text-secondary">
          {adjusting ? "Close crop" : "Adjust crop"}
        </button>
        <div className="flex shrink-0 items-center">
          <label className="btn btn-quiet min-h-11 px-2 text-xs font-bold text-brand">
            <ImagePlus aria-hidden="true" size={14} />
            <span className="sr-only sm:not-sr-only">Replace</span>
            <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(event) => { const file = event.target.files?.[0]; if (!file) return; if (isSupportedImageType(file.type) && isWithinImageLimit(file.size, PORTFOLIO_IMAGE_MAX_BYTES)) onReplace(projectId, image.id, file); event.target.value = ""; }} />
          </label>
          <button type="button" onClick={() => onRemove(projectId, image.id)} className="btn btn-quiet min-h-11 px-2 text-danger" aria-label="Remove project image">
            <Trash2 aria-hidden="true" size={15} />
          </button>
        </div>
      </figcaption>
    </figure>;
}
function Field({ id, label, value, placeholder, type = "text", required, onChange }: any) {
    return <div className="form-group">
      <label htmlFor={id} className="form-label">
        {label}
        <span className="field-requirement">{required ? "Required" : "Optional"}</span>
      </label>
      <input id={id} type={type} value={value} placeholder={placeholder} required={required} onChange={onChange} className="form-input text-[16px]" />
    </div>;
}
