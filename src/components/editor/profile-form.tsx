"use client";
import { TextField } from "@/components/editor/text-field";
import { PROFILE_IDENTITY_LIMITS, PROFILE_TYPES, PROFILE_TYPE_LABELS, STUDENT_STATUS_SUGGESTIONS, createDefaultProfileIdentity, normalizeProfileIdentity, setProfileTypeEnabled, type ProfileIdentity } from "@/types/profile-identity";
import { SUGGESTED_GAMES } from "@/types/profile-sections";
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
const gamerFields = [
    {
        key: "ign",
        label: "In-game name (IGN)",
        placeholder: "e.g. CaseyPlays"
    },
    {
        key: "mainGame",
        label: "Main game",
        placeholder: "e.g. Mobile Legends: Bang Bang",
        list: "profile-main-game-options"
    },
    {
        key: "team",
        label: "Team / Guild",
        placeholder: "e.g. Night Owls Guild"
    }
] as const;
const profileTypeNotes = {
    professional: "Work, services, booking and reviews.",
    student: "School, projects and achievements.",
    gamer: "Gaming IDs, highlights and achievements."
};
export function ProfileForm({ draft, errors, onChange }: any) {
    // Turning a type off only hides its fields and its group on the card:
    // every type's details stay in the draft and are saved, so nothing
    // entered is lost.
    const identity: ProfileIdentity = normalizeProfileIdentity(draft.identity ?? createDefaultProfileIdentity());
    const updateIdentity = (changes: Partial<ProfileIdentity>) => onChange("identity", { ...identity, ...changes });
    const onTypes = identity.profileTypes;
    return <section aria-label="Profile details">
      <p className="editor-section-note">
        All fields here are optional. Other details have their own section.
      </p>
      <div className="space-y-5">
        <fieldset className="form-group">
          <legend className="form-label">Profile types</legend>
          <p className="text-sm text-text-secondary">
            Turn on every type that fits you. Each one gets its own group in your card&apos;s menu and in Content. Turning one off keeps its details saved.
          </p>
          <ul className="profile-type-toggles">
            {PROFILE_TYPES.map((type) => {
                const on = onTypes.includes(type);
                const lastOn = on && onTypes.length === 1;
                return <li className="profile-type-toggle-row" key={type}>
              <div className="min-w-0">
                <span className="profile-type-toggle-title">{PROFILE_TYPE_LABELS[type]}</span>
                <span className="profile-type-toggle-note">{lastOn ? "At least one type stays on." : profileTypeNotes[type]}</span>
              </div>
              <label className="section-visibility-toggle">
                <input type="checkbox" role="switch" aria-label={`${PROFILE_TYPE_LABELS[type]} profile type`} checked={on} disabled={lastOn} onChange={(event) => onChange("identity", setProfileTypeEnabled(identity, type, event.target.checked))} />
                <span className="section-toggle-track" aria-hidden="true" />
                <span className="section-toggle-label" aria-hidden="true">{on ? "ON" : "OFF"}</span>
              </label>
            </li>;
            })}
          </ul>
        </fieldset>
        {onTypes.length > 1 ? <fieldset className="form-group">
          <legend className="form-label">Shown under your name</legend>
          <div className="flex gap-2" role="group" aria-label="Shown under your name">
            {onTypes.map((type) => <button
              type="button"
              aria-pressed={identity.profileType === type}
              onClick={() => updateIdentity({ profileType: type })}
              className={`btn min-h-11 flex-1 border px-2 ${identity.profileType === type ? "border-brand bg-brand text-white" : "border-border bg-surface text-text-secondary"}`}
              key={type}
            >
              {PROFILE_TYPE_LABELS[type]}
            </button>)}
          </div>
        </fieldset> : null}
        <TextField
          id="profile-name"
          label="Full name"
          value={draft.name}
          placeholder="e.g. Marco Reyes"
          autoComplete="name"
          error={errors.name}
          onChange={(event) => onChange("name", event.target.value)}
        />
        {onTypes.includes("professional") ? <div className="profile-type-fields" role="group" aria-label="Professional details">
          {onTypes.length > 1 ? <h3 className="profile-type-fields-heading">Professional details</h3> : null}
          {professionalFields.map((field) => <TextField
            id={`profile-${field.key}`}
            label={field.label}
            value={draft[field.key]}
            placeholder={field.placeholder}
            autoComplete={field.autoComplete}
            error={errors[field.key]}
            onChange={(event) => onChange(field.key, event.target.value)}
            key={field.key}
          />)}
        </div> : null}
        {onTypes.includes("student") ? <div className="profile-type-fields" role="group" aria-label="Student details">
          {onTypes.length > 1 ? <h3 className="profile-type-fields-heading">Student details</h3> : null}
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
        </div> : null}
        {onTypes.includes("gamer") ? <div className="profile-type-fields" role="group" aria-label="Gamer details">
          {onTypes.length > 1 ? <h3 className="profile-type-fields-heading">Gamer details</h3> : null}
          {gamerFields.map((field) => <TextField
            id={`profile-${field.key}`}
            label={field.label}
            value={identity[field.key]}
            placeholder={field.placeholder}
            list={"list" in field ? field.list : undefined}
            autoComplete="off"
            maxLength={PROFILE_IDENTITY_LIMITS[field.key]}
            onChange={(event) => updateIdentity({ [field.key]: event.target.value })}
            key={field.key}
          />)}
          <datalist id="profile-main-game-options">
            {SUGGESTED_GAMES.map((option) => <option value={option} key={option} />)}
          </datalist>
        </div> : null}
      </div>
    </section>;
}
