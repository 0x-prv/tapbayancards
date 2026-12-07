import { Download } from "lucide-react";
import { ProfileSectionHeading } from "@/components/profile/profile-section-navigation";
export function ProfileResumeSection({ resume, slug, heading, id = "resume-cv", icon = "file-text" }: any) {
    if (!resume?.isPublic) return null;
    const url = `/api/resume/card/${encodeURIComponent(slug)}`;
    return <section id={id} tabIndex={-1} className="public-profile-panel profile-resume-panel" aria-labelledby={`${id}-heading`}>
      <ProfileSectionHeading id={`${id}-heading`} icon={icon} title={heading || resume.title.trim() || "CV / Résumé"} />
      <p className="profile-resume-filename">{resume.fileName}</p>
      <div className="profile-resume-actions">
        <a href={url} target="_blank" rel="noopener noreferrer">View Résumé</a>
        <a href={`${url}?download=1`}>
          <Download aria-hidden="true" size={15} />
          Download PDF
        </a>
      </div>
    </section>;
}
