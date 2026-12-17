import type { ProfileNavigationSection } from "./profile-sections.ts";
import { profileSectionPath } from "./profile-section-routes.ts";
import { normalizeProfileIdentity, PROFILE_TYPE_LABELS, type ProfileIdentity } from "../types/profile-identity.ts";
import { groupProfileMenuSections } from "../types/profile-sections.ts";

export type ProfileMenuGroupData = { key: string; label: string; links: Array<{ id: string; label: string; icon: string; href: string }> };

/** Builds the public menu's groups from the card's visible sections and the owner's turned-on profile types. */
export function buildProfileMenuGroups(slug: string, identity: Partial<ProfileIdentity> | null | undefined, sections: readonly ProfileNavigationSection[]): ProfileMenuGroupData[] {
  const { profileTypes } = normalizeProfileIdentity(identity);
  return groupProfileMenuSections(sections, profileTypes).map((group) => ({
    key: group.key,
    label: group.key === "more" ? "More" : PROFILE_TYPE_LABELS[group.key],
    links: group.sections.map((section) => ({ id: section.id, label: section.label, icon: section.icon, href: profileSectionPath(slug, section.id) })),
  }));
}
