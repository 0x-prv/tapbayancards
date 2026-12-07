"use client";
import { TextField } from "@/components/editor/text-field";
const fields = [
    {
        key: "name",
        label: "Full name",
        placeholder: "e.g. Marco Reyes",
        autoComplete: "name"
    },
    {
        key: "title",
        label: "Job title",
        placeholder: "e.g. Professional Barber",
        autoComplete: "organization-title"
    },
    {
        key: "business",
        label: "Business name",
        placeholder: "e.g. Marco's Barbershop",
        autoComplete: "organization"
    }
];
export function ProfileForm({ draft, errors, onChange }: any) {
    return <section aria-label="Profile details">
      <p className="editor-section-note">
        Your name, job title, and business name are needed to save. Other details have their own section.
      </p>
      <div className="space-y-5">
        {fields.map((field) => <TextField
          id={`profile-${field.key}`}
          label={field.label}
          value={draft[field.key]}
          placeholder={field.placeholder}
          autoComplete={field.autoComplete}
          required
          error={errors[field.key]}
          onChange={(event) => onChange(field.key, event.target.value)}
          key={field.key}
        />)}
      </div>
    </section>;
}
