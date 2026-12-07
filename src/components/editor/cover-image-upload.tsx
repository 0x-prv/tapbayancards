"use client";

import { ImagePlus, Images, Trash2 } from "lucide-react";
import type { ChangeEvent } from "react";
import { useState } from "react";
import { COVER_IMAGE_MAX_BYTES, isSupportedImageType, isWithinImageLimit } from "@/components/editor/media-validation";
import { imageAdjustmentStyle } from "@/lib/image-adjustment-style";

type CoverImageUploadProps = {
  previewUrl?: string;
  hasCustomCover?: boolean;
  onChange: (url: string | undefined) => void;
  onFileChange?: (file: File | null) => void;
  adjustment?: import("@/types/image-adjustment").ImageAdjustment;
};

export function CoverImageUpload({ previewUrl, hasCustomCover = Boolean(previewUrl), onChange, onFileChange, adjustment }: CoverImageUploadProps) {
  const [error, setError] = useState<string>();

  function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!isSupportedImageType(file.type)) {
      setError("Choose a JPG, PNG, or WEBP image.");
      return;
    }
    if (!isWithinImageLimit(file.size, COVER_IMAGE_MAX_BYTES)) {
      setError("Keep your cover image under 8 MB.");
      return;
    }
    setError(undefined);
    onChange(URL.createObjectURL(file));
    onFileChange?.(file);
    event.target.value = "";
  }

  return (
    <section className="space-y-5" aria-labelledby="cover-image-heading">
      <div>
        <h3 id="cover-image-heading" className="section-title text-text-primary">Your cover photo</h3>
        <p className="body-text mt-2 max-w-[58ch] text-text-secondary">Upload a custom image for the top of your public card. Without one, the cover uses a clean theme-aware background.</p>
      </div>
      <div className="space-y-4 rounded-tap-lg border border-border bg-surface p-4 shadow-[var(--shadow-xs)]">
        <div className="relative aspect-[16/6] min-h-28 w-full overflow-hidden rounded-tap-md border border-gold/40 bg-brand-soft">
          {previewUrl ? (
            // Show a local preview while the owner decides whether to save the image.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={previewUrl} alt="Cover image preview" width={1280} height={480} className="h-full w-full object-cover" style={imageAdjustmentStyle(adjustment)} />
          ) : (
            <div className="flex h-full items-center justify-center gap-2 text-sm font-semibold text-brand"><Images aria-hidden="true" size={20} /> No cover image yet</div>
          )}
        </div>
        <div>
          <p className="text-sm font-semibold text-text-primary">JPG, PNG, or WEBP up to 8 MB.</p>
          <p className="mt-1 max-w-[58ch] text-sm leading-6 text-text-secondary">The image is uploaded securely when you save. Keep the subject near the center so it crops well on smaller screens.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <label className="btn btn-secondary min-h-11 cursor-pointer">
              <ImagePlus aria-hidden="true" size={15} />
              {hasCustomCover ? "Replace cover" : "Upload custom cover"}
              <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={handleFile} />
            </label>
            {hasCustomCover ? <button type="button" onClick={() => { onChange(undefined); onFileChange?.(null); }} className="btn btn-quiet min-h-11 text-danger hover:bg-danger-surface"><Trash2 aria-hidden="true" size={15} /> Remove</button> : null}
          </div>
          {error ? <p role="alert" className="mt-2 text-sm font-semibold text-danger">{error}</p> : null}
        </div>
      </div>
    </section>
  );
}
