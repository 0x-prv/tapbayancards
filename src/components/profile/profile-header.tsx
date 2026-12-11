import { ProfileCoverImage } from "@/components/profile/profile-cover-image";
import { ProfilePhoto } from "@/components/profile/profile-photo";
import { ProfessionCover } from "@/components/profile/profession-covers/profession-cover";
import { Eye } from "lucide-react";
import { ProfileStatusBubble } from "@/components/profile/profile-status-bubble";
import { getProfileIdentityLines } from "@/types/profile-identity";
export function ProfileHeader({ profile, theme, viewCount }: any) {
    const noCover = profile.professionCover?.mode === "no-cover";
    const identityLines = getProfileIdentityLines(profile);
    const usesProfessionCover = profile.professionCover?.mode === "animated-profession" || profile.professionCover?.mode === "static-profession";
    return <section className={`public-profile-panel profile-identity-card${noCover ? " profile-identity-card--no-cover" : ""}`} aria-label="Profile">
      {!noCover ? usesProfessionCover && profile.professionCover ? <ProfessionCover settings={profile.professionCover} theme={theme} /> : <ProfileCoverImage customImageUrl={profile.coverImageUrl} adjustment={profile.coverImageAdjustment} /> : null}
      <div className="profile-identity-body">
        {profile.profileStatus?.enabled ? <ProfileStatusBubble status={profile.profileStatus} /> : null}
        <ProfilePhoto name={profile.name} imageUrl={profile.profileImageUrl} adjustment={profile.profileImageAdjustment} shape={profile.profilePhotoShape} softFade={profile.profilePhotoSoftFade} />
        <div className="profile-identity-copy">
          {profile.name.trim() ? <h1 className="profile-name" title={profile.name}>{profile.name}</h1> : null}
          {identityLines.map((line, index) => <p className={index === 0 ? "profile-title" : "profile-business"} title={line.value} key={line.kind}>{line.value}</p>)}
          {viewCount !== undefined ? <p className="profile-view-count" aria-label={`${viewCount.toLocaleString()} profile views`}>
            <Eye aria-hidden="true" size={14} />
            <span>{viewCount.toLocaleString()}</span>
          </p> : null}
        </div>
      </div>
    </section>;
}
