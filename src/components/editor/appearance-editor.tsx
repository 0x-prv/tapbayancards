"use client";
import { CoverImageUpload } from "@/components/editor/cover-image-upload";
import { getIndustryTheme } from "@/lib/themes";
import { PhotoAdjustmentEditor } from "@/components/editor/photo-adjustment-editor";
import { ProfilePhotoUpload } from "@/components/editor/profile-photo-upload";
import { ProfessionCoverPicker } from "@/components/profile/profession-covers/profession-cover-picker";
import { DEFAULT_NEW_PROFESSION_COVER, PROFESSION_COVER_MODES } from "@/types/profession-cover";
import { ProfileStatusEditor } from "@/components/editor/profile-status-editor";
export function AppearanceEditor({ industry, professionCover, onProfessionCoverChange, profileImageUrl, profileImageAdjustment, profilePhotoShape, profilePhotoSoftFade, profileName, onProfileImageChange, onProfileFileChange, onProfilePhotoShapeChange, onProfilePhotoSoftFadeChange, onProfileImageAdjustmentChange, coverImageUrl, coverImageAdjustment, onCoverChange, onCoverFileChange, onCoverAdjustmentChange, profileStatus, onProfileStatusChange }: any) {
    const theme = getIndustryTheme(industry);
    const cover = professionCover ?? DEFAULT_NEW_PROFESSION_COVER;
    const showPhotoCover = professionCover === null || cover.mode === "custom-photo";
    const updateCover = (changes: any) => onProfessionCoverChange({ ...cover, ...changes });
    const modeLabels = { "animated-profession": "Moving cover", "static-profession": "Still cover", "custom-photo": "My cover photo", "no-cover": "No cover" };
    return <div className="space-y-9" aria-label="Appearance and cover settings">
      <section aria-labelledby="profession-cover-heading" className="profession-cover-settings owner-appearance-group">
        <h2 id="profession-cover-heading" className="section-title text-text-primary">Cover style</h2>
        <p className="body-text mt-2 max-w-[58ch] text-text-secondary">
          Choose a moving or still cover, use your own photo, or hide the cover.
        </p>
        {professionCover === null && <p className="profession-cover-legacy-note">
          Your current cover is unchanged until you select a cover mode.
        </p>}
        <div className="profession-cover-mode-options" role="group" aria-label="Cover mode">
          {PROFESSION_COVER_MODES.map((mode) => <button type="button" aria-pressed={professionCover?.mode === mode} className={`profession-cover-mode-option${professionCover?.mode === mode ? " is-selected" : ""}`} onClick={() => onProfessionCoverChange({ ...cover, mode, animationEnabled: mode === "animated-profession" ? cover.animationEnabled : false })} key={mode}>
            {modeLabels[mode]}
          </button>)}
        </div>
        {(cover.mode === "animated-profession" || cover.mode === "static-profession") && <>
          <label className="profession-cover-label-field">Words on the cover 
            <span className="field-requirement">Optional</span>
            <input type="text" maxLength={80} value={cover.label ?? ""} placeholder="Uses your job title if left blank" onChange={(event) => updateCover({ label: event.target.value || null })} />
          </label>
          <ProfessionCoverPicker value={cover.profession} accentColor={cover.accentColor ?? theme.colors.accent} onChange={(profession: any) => updateCover({ profession })} />
          <div className="profession-cover-options-row">
            <label className="profession-cover-color-field">
              <input type="checkbox" checked={cover.accentColor !== null} onChange={(event) => updateCover({ accentColor: event.target.checked ? theme.colors.accent : null })} /> Choose an accent color
            </label>
            {cover.accentColor !== null && <input aria-label="Profession cover accent color" type="color" value={cover.accentColor} onChange={(event) => updateCover({ accentColor: event.target.value })} />}
            {cover.mode === "animated-profession" && <label className="profession-cover-color-field">
              <input type="checkbox" checked={cover.animationEnabled} onChange={(event) => updateCover({ animationEnabled: event.target.checked })} /> Move the cover
            </label>}
          </div>
        </>}
      </section>
      <section aria-labelledby="profile-photo-appearance-heading" className="owner-appearance-group">
        <h2 id="profile-photo-appearance-heading" className="section-title text-text-primary">
          Profile Photo
        </h2>
        <ProfilePhotoUpload previewUrl={profileImageUrl} name={profileName} adjustment={profileImageAdjustment} shape={profilePhotoShape} softFade={profilePhotoSoftFade} onChange={onProfileImageChange} onFileChange={onProfileFileChange} />
        <div className="mt-4 grid gap-5 sm:grid-cols-2">
          <fieldset>
            <legend className="form-label">Photo shape</legend>
            <div className="mt-2 flex gap-2">
              {[
                                            "square",
                                            "circle"
                                        ].map((shape) => <button type="button" aria-pressed={profilePhotoShape === shape} onClick={() => onProfilePhotoShapeChange(shape)} className={`btn min-h-11 flex-1 border ${profilePhotoShape === shape ? "border-brand bg-brand text-white" : "border-border bg-surface text-text-secondary"}`} key={shape}>
                {shape === "square" ? "Square" : "Circle"}
              </button>)}
            </div>
          </fieldset>
          <label className="flex min-h-11 items-center justify-between gap-3">
            <span className="form-label">Fade the photo edges</span>
            <span className="flex items-center gap-2 text-sm font-semibold">
              <input type="checkbox" checked={profilePhotoSoftFade} onChange={(event) => onProfilePhotoSoftFadeChange(event.target.checked)} className="h-5 w-5 accent-brand" />
              {profilePhotoSoftFade ? "On" : "Off"}
            </span>
          </label>
        </div>
        {profileImageUrl ? <PhotoAdjustmentEditor label="Profile photo framing" source={profileImageUrl} shape={profilePhotoShape} softFade={profilePhotoSoftFade} value={profileImageAdjustment} onChange={onProfileImageAdjustmentChange} /> : <p className="mt-3 text-sm text-text-secondary">
          Choose a profile photo above to adjust its framing.
        </p>}
      </section>
      {showPhotoCover && <>
        <CoverImageUpload previewUrl={coverImageUrl} hasCustomCover={Boolean(coverImageUrl)} adjustment={coverImageAdjustment} onChange={onCoverChange} onFileChange={onCoverFileChange} />
        {coverImageUrl ? <PhotoAdjustmentEditor label="Cover photo framing" source={coverImageUrl} shape="cover" value={coverImageAdjustment} onChange={onCoverAdjustmentChange} /> : null}
      </>}
      <ProfileStatusEditor value={profileStatus} profileImageUrl={profileImageUrl} profileName={profileName} onChange={onProfileStatusChange} onSongOnRepeatChange={(music: any) => onProfileStatusChange({ ...profileStatus, music, changed: profileStatus.changed })} />
    </div>;
}
