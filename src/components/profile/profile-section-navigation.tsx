import { Award, BriefcaseBusiness, Building2, CalendarDays, Camera, Clock3, Gamepad2, FileText, FolderKanban, Globe2, GraduationCap, Heart, Mail, MapPin, Package, Quote, Sparkles, Star, Trophy, UserRound, Wrench } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { PublicProfile } from "@/types/profile";
import { getProfileNavigationSections } from "@/lib/profile-sections";
import type { ProfileSectionIcon } from "@/types/profile-sections";
import type { ProfileNavigationSection } from "@/lib/profile-sections";
import { profileSectionPath } from "@/lib/profile-section-routes";
import Link from "next/link";
import type { ReactNode } from "react";

const icons: Record<ProfileSectionIcon, LucideIcon> = { user: UserRound, folder: FolderKanban, wrench: Wrench, briefcase: BriefcaseBusiness, sparkles: Sparkles, building: Building2, "graduation-cap": GraduationCap, award: Award, trophy: Trophy, quote: Quote, "file-text": FileText, package: Package, clock: Clock3, "map-pin": MapPin, calendar: CalendarDays, mail: Mail, star: Star, heart: Heart, globe: Globe2, camera: Camera, gamepad: Gamepad2 };

export function ProfileSectionIconView({ icon, size = 18 }: { icon: string; size?: number }) {
  const Icon = icons[icon as ProfileSectionIcon] ?? icons.folder;
  return <Icon aria-hidden="true" size={size} strokeWidth={1.8} />;
}

export function ProfileSectionHeading({ id, icon, title, action }: { id: string; icon: string; title: string; action?: ReactNode }) {
  return <div className="profile-section-heading-row"><h2 id={id} className="profile-section-heading"><ProfileSectionIconView icon={icon} size={17} /><span>{title}</span></h2>{action}</div>;
}

export function ProfileSectionNavigation({ profile, interactive = true, sections: suppliedSections, onSelectSection }: { profile: PublicProfile; interactive?: boolean; sections?: ProfileNavigationSection[]; onSelectSection?: (section: ProfileNavigationSection) => void }) {
  const sections = suppliedSections ?? getProfileNavigationSections(profile);
  if (!sections.length) return null;

  return (
    <nav className="profile-section-navigation" aria-label="Profile sections">
      <h2 className="profile-section-navigation-title">Explore</h2>
      <ul>
        {sections.map((section) => {
          const { id, label } = section;
          return (
            <li key={id}>
              {onSelectSection ? (
                <button type="button" onClick={() => onSelectSection(section)} className="profile-section-navigation-link profile-section-navigation-button">
                  <ProfileSectionIconView icon={section.icon} />
                  <span>{label}</span>
                </button>
              ) : interactive ? (
                <Link href={profileSectionPath(profile.slug, id)} className="profile-section-navigation-link">
                  <ProfileSectionIconView icon={section.icon} />
                  <span>{label}</span>
                </Link>
              ) : (
                <span className="profile-section-navigation-link" aria-hidden="true">
                  <ProfileSectionIconView icon={section.icon} />
                  <span>{label}</span>
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
