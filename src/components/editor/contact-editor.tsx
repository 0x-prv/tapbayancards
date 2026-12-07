"use client";
import { TextField } from "@/components/editor/text-field";
export function ContactEditor({ draft, errors, onChange }: any) {
    return <section aria-label="Contact details">
      <p className="editor-section-note">Add your contact details so visitors can reach you.</p>
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField id="contact-phone" label="Phone number" value={draft.phone} placeholder="+63 917 123 4567" autoComplete="tel" inputMode="tel" type="tel" required error={errors.phone} onChange={(event) => onChange("phone", event.target.value)} />
        <TextField id="contact-email" label="Email address" value={draft.email} placeholder="you@example.com" autoComplete="email" inputMode="email" type="email" required error={errors.email} onChange={(event) => onChange("email", event.target.value)} />
      </div>
    </section>;
}
