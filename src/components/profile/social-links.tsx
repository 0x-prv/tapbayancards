import { SocialIconLinks } from "@/components/profile/social-icon-links";
export function SocialLinks({ profile }: any) {
    return <nav className="profile-social-panel" aria-label="Social media">
      <SocialIconLinks socials={profile.socials} profileName={profile.name} />
    </nav>;
}
