import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ProfilePhoto } from "@/components/profile/profile-photo";
import { ProfileSectionContent } from "@/components/profile/profile-section-content";
import { ProfileSectionIconView } from "@/components/profile/profile-section-navigation";
import { PublicProfileView } from "@/components/profile/public-profile-view";
import { getProfileIdentityLines } from "@/types/profile-identity";
import { ProfileMenu } from "@/components/profile/profile-menu";
import { buildProfileMenuGroups } from "@/lib/profile-menu";
import { getProfileNavigationSections } from "@/lib/profile-sections";
export function PublicSectionView({ profile, section, isOwner }: any) {
    const backHref = `/card/${encodeURIComponent(profile.slug)}`;
    const identityLine = getProfileIdentityLines(profile)[0]?.value;
    return <PublicProfileView isOwner={isOwner} slug={profile.slug} title={profile.name} appearanceMode={profile.appearanceMode === "dark" ? "dark" : "light"}>
      <div className="public-profile-content public-section-page-content">
        <Link className="profile-back-link" href={backHref}>
          <ArrowLeft aria-hidden="true" size={17} />
          Back to Profile
        </Link>
        <div className="section-profile-reference">
          <ProfilePhoto name={profile.name} imageUrl={profile.profileImageUrl} adjustment={profile.profileImageAdjustment} shape={profile.profilePhotoShape} softFade={profile.profilePhotoSoftFade} />
          <div>
            <p className="section-profile-reference-name">{profile.name}</p>
            {identityLine ? <p className="section-profile-reference-title">{identityLine}</p> : null}
          </div>
        </div>
        <header className="public-section-heading-row">
          <ProfileSectionIconView icon={section.icon} size={21} />
          <h1 className="public-section-heading">{section.label}</h1>
        </header>
        <ProfileSectionContent profile={profile} sectionId={section.id} vcardUrl="#" vcardFilename="contact.vcf" />
        <footer className="public-profile-footer">
          <ProfileMenu groups={buildProfileMenuGroups(profile.slug, profile.identity, getProfileNavigationSections(profile))} />
          <Link href={backHref} aria-label={`${profile.name} Tapbayan Cards profile`}>
            Powered by Tapbayan Cards
          </Link>
        </footer>
      </div>
    </PublicProfileView>;
}
