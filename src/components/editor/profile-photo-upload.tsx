"use client";
import { ImagePlus, Trash2 } from "lucide-react";
import { useState } from "react";
import { isSupportedImageType, isWithinImageLimit, PROFILE_IMAGE_MAX_BYTES } from "@/components/editor/media-validation";
import { ProfilePhoto } from "@/components/profile/profile-photo";
export function ProfilePhotoUpload({ previewUrl, name, onChange, onFileChange, adjustment, shape = "circle", softFade = false }: any) {
    const [error, setError] = useState<string | undefined>();
    function handleFile(event: any) {
        const file = event.target.files?.[0];
        if (!file) return;
        if (!isSupportedImageType(file.type)) {
            setError("Choose a JPG, PNG, or WEBP image.");
            return;
        }
        if (!isWithinImageLimit(file.size, PROFILE_IMAGE_MAX_BYTES)) {
            setError("Keep your profile photo under 5 MB.");
            return;
        }
        setError(undefined);
        onChange(URL.createObjectURL(file));
        onFileChange?.(file);
        event.target.value = "";
    }
    return <section className="space-y-5" aria-labelledby="profile-photo-heading">
      <div>
        <h3 id="profile-photo-heading" className="section-title text-text-primary">Profile photo</h3>
        <p className="body-text mt-2 max-w-[58ch] text-text-secondary">
          Use a clear image that still reads well inside the public card.
        </p>
      </div>
      <div
        className="rounded-tap-lg border border-border bg-surface p-4 shadow-[var(--shadow-xs)] sm:flex sm:items-center sm:gap-5"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="profile-photo-upload-preview">
            <ProfilePhoto
              name={name || "Tapbayan"}
              imageUrl={previewUrl}
              adjustment={adjustment}
              shape={shape}
              softFade={softFade}
            />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-text-primary">JPG, PNG, or WEBP up to 5 MB.</p>
            <p className="mt-1 max-w-[48ch] text-sm leading-6 text-text-secondary">
              The image is uploaded when you save. A failed save after upload may leave media stored; the result is shown clearly below.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <label className="btn btn-secondary min-h-11 cursor-pointer">
                <ImagePlus aria-hidden="true" size={15} />
                {previewUrl ? "Replace photo" : "Choose photo"}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  onChange={handleFile}
                />
              </label>
              {previewUrl ? <button
                type="button"
                onClick={() => {
                                                onChange(undefined);
                                                onFileChange?.(null);
                                            }}
                className="btn btn-quiet min-h-11 text-danger hover:bg-danger-surface"
              >
                <Trash2 aria-hidden="true" size={15} />
                {" Remove"}
              </button> : null}
            </div>
            {error ? <p role="alert" className="mt-2 text-sm font-semibold text-danger">{error}</p> : null}
          </div>
        </div>
      </div>
    </section>;
}
