"use client";
import { TextField } from "@/components/editor/text-field";
import { PROFILE_IDENTITY_LIMITS, STUDENT_STATUS_SUGGESTIONS, createDefaultProfileIdentity, type ProfileIdentity, type ProfileType } from "@/types/profile-identity";
const professionalFields = [
    {
        key: "title",
        label: "Profession / Job title",
        placeholder: "e.g. Professional Barber",
        autoComplete: "organization-title"
    },
    {
        key: "business",
        label: "Company / Business",
        placeholder: "e.g. Marco's Barbershop",
        autoComplete: "organization"
    }
] as const;
const studentFields = [
    {
        key: "studentStatus",
        label: "Student status",
        placeholder: "e.g. College Student",
        list: "profile-student-status-options"
    },
    {
        key: "school",
        label: "School / University",
        placeholder: "e.g. University of the Philippines"
    },
    {
        key: "course",
        label: "Course / Program",
        placeholder: "e.g. BS Computer Science"
    }
] as const;
const profileTypes: Array<{ id: ProfileType; label: string }> = [
    { id: "professional", label: "Professional" },
    { id: "student", label: "Student" }
];
export function ProfileForm({ draft, errors, onChange }: any) {
    // Switching type only changes which fields are shown: both sets stay in
    // the draft and are saved, so nothing entered under the other type is lost.
    const identity: ProfileIdentity = draft.identity ?? createDefaultProfileIdentity();
    const updateIdentity = (changes: Partial<ProfileIdentity>) => onChange("identity", { ...identity, ...changes });
    return <section aria-label="Profile details">
      <p className="editor-section-note">
        All fields here are optional. Other details have their own section.
      </p>
      <div className="space-y-5">
        <fieldset className="form-group">
          <legend className="form-label">Profile type</legend>
          <div className="flex gap-2" role="group" aria-label="Profile type">
            {profileTypes.map((type) => <button
              type="button"
              aria-pressed={identity.profileType === type.id}
              onClick={() => updateIdentity({ profileType: type.id })}
              className={`btn min-h-11 flex-1 border ${identity.profileType === type.id ? "border-brand bg-brand text-white" : "border-border bg-surface text-text-secondary"}`}
              key={type.id}
            >
              {type.label}
            </button>)}
          </div>
        </fieldset>
        <TextField
          id="profile-name"
          label="Full name"
          value={draft.name}
          placeholder="e.g. Marco Reyes"
          autoComplete="name"
          error={errors.name}
          onChange={(event) => onChange("name", event.target.value)}
        />
        {identity.profileType === "student" ? <>
          {studentFields.map((field) => <TextField
            id={`profile-${field.key}`}
            label={field.label}
            value={identity[field.key]}
            placeholder={field.placeholder}
            list={"list" in field ? field.list : undefined}
            maxLength={PROFILE_IDENTITY_LIMITS[field.key]}
            onChange={(event) => updateIdentity({ [field.key]: event.target.value })}
            key={field.key}
          />)}
          <datalist id="profile-student-status-options">
            {STUDENT_STATUS_SUGGESTIONS.map((option) => <option value={option} key={option} />)}
          </datalist>
        </> : professionalFields.map((field) => <TextField
          id={`profile-${field.key}`}
          label={field.label}
          value={draft[field.key]}
          placeholder={field.placeholder}
          autoComplete={field.autoComplete}
          error={errors[field.key]}
          onChange={(event) => onChange(field.key, event.target.value)}
          key={field.key}
        />)}
      </div>
    </section>;
}
