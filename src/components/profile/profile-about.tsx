import { ProfileSectionHeading } from "@/components/profile/profile-section-navigation";
export function ProfileAbout({ bio, heading = "About Me", id = "about-me", icon = "user" }: any) {
    if (!bio.trim()) return null;
    const idHeading = `${id}-heading`;
    const excerptLength = 360;
    return <section id={id} tabIndex={-1} className="public-profile-panel profile-about-panel" aria-labelledby={idHeading}>
      <ProfileSectionHeading id={idHeading} icon={icon} title={heading} />
      {bio.length > excerptLength ? <details className="profile-about-details">
        <summary aria-controls={`${id}-full-copy`}>
          <span className="profile-about-excerpt">
            {bio.slice(0, excerptLength).trimEnd()}
            …
          </span>
          <span className="profile-about-read-more">Read more</span>
          <span className="profile-about-read-less">Read less</span>
        </summary>
        <p id={`${id}-full-copy`} className="profile-about-copy">{bio}</p>
      </details> : <p className="profile-about-copy">{bio}</p>}
    </section>;
}
