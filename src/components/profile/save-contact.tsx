import { Download } from "lucide-react";
export function SaveContact({ href, filename, name }: { href: string; filename: string; name: string }) {
    return <a href={href} download={filename} aria-label={`Save ${name} to contacts`} className="profile-primary-action profile-save-contact">
      <Download aria-hidden="true" size={18} />
      <span>Save Contact</span>
    </a>;
}
