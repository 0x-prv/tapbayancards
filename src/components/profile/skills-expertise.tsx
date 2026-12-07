import { ProfileSectionHeading } from "@/components/profile/profile-section-navigation";
export function SkillsExpertise({ skills = [], certifications = [], mode = "all", id, heading: customHeading, icon = mode === "certifications" ? "award" : "wrench" }: any) {
    const publicSkills = skills.filter((skill: any) => skill.name.trim());
    const publicCertifications = certifications.filter((certification: any) => certification.title.trim());
    const showSkills = mode !== "certifications" && publicSkills.length > 0;
    const showCertifications = mode !== "skills" && publicCertifications.length > 0;
    if (!showSkills && !showCertifications) return null;
    const heading = customHeading ?? (mode === "skills" ? "Skills" : mode === "certifications" ? "Certifications" : "Skills & Expertise");
    const headingId = id ? `${id}-heading` : "expertise-heading";
    return <section id={id} tabIndex={id ? -1 : undefined} className={`public-profile-panel profile-expertise-panel${mode === "certifications" ? " profile-expertise-panel--certifications" : ""}`} aria-labelledby={headingId}>
      <ProfileSectionHeading id={headingId} icon={icon} title={heading} />
      {showSkills ? <ul className="profile-expertise-tags">
        {publicSkills.map((skill: any, index: any) => <li className="profile-expertise-tag" key={`${skill.name}-${index}`}>
          <strong>{skill.name}</strong>
          {skill.specialization?.trim() ? <span>{skill.specialization}</span> : null}
          {skill.proficiency ? <span className="profile-expertise-level">{skill.proficiency}</span> : null}
        </li>)}
      </ul> : null}
      {showCertifications ? <ul className="profile-certification-list">
        {publicCertifications.map((certification: any, index: any) => <li key={`${certification.title}-${index}`}>
          <strong>{certification.title}</strong>
          {[
                                certification.issuer.trim(),
                                certification.year
                            ].filter(Boolean).length ? <span>
            {[
                                    certification.issuer.trim(),
                                    certification.year
                                ].filter(Boolean).join(" · ")}
          </span> : null}
        </li>)}
      </ul> : null}
    </section>;
}
