import { getProfileNavigationSections } from "@/lib/profile-sections";
import type { ProfileNavigationSection } from "@/lib/profile-sections";
import type { PublicProfile } from "@/types/profile";

export function resolveProfileSection(profile: PublicProfile, sectionId: string, availability?: { projects?: boolean }): ProfileNavigationSection | null {
  return getProfileNavigationSections(profile, availability).find((section) => section.id === sectionId) ?? null;
}

export function profileSectionPath(slug: string, sectionId: string): string {
  if (sectionId === "gallery") return `/card/${encodeURIComponent(slug)}#gallery`;
  return `/card/${encodeURIComponent(slug)}/${encodeURIComponent(sectionId)}`;
}
