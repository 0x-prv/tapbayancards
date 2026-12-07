import { notFound } from "next/navigation";
import { getOptionalOwnerPageSession } from "@/lib/auth/owner-session";
import { filterPublicProfileSections, matchesOwnerCard } from "@/lib/profile-sections";
import { resolveProfileSection } from "@/lib/profile-section-routes";
import { loadPublicProfilePage } from "@/lib/public-profile-page";
import { PublicSectionView } from "@/components/profile/public-section-view";
export const dynamic = "force-dynamic";
export const revalidate = 0;
async function resolveRequestedSection(slug: any, sectionId: any, loadProjectContent = false) {
    if (sectionId === "gallery") return null;
    const loaded = await loadPublicProfilePage(slug, { includeProjects: loadProjectContent && sectionId === "projects", includeSocials: false, checkProjects: sectionId === "projects" });
    if (!loaded) return null;
    const profile = filterPublicProfileSections(loaded.profile, { projects: loaded.projectsAvailable });
    const section = resolveProfileSection(profile, sectionId, { projects: loaded.projectsAvailable });
    if (!section) return null;
    return { ...loaded, profile, section };
}
export async function generateMetadata({ params }: any) {
    const { slug, section: sectionId } = await params;
    const resolved = await resolveRequestedSection(slug, sectionId);
    if (!resolved) return { title: "Section unavailable", robots: { index: false, follow: false } };
    const { profile, section } = resolved;
    const canonical = new URL(`/card/${encodeURIComponent(slug)}/${encodeURIComponent(section.id)}`, process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").toString();
    const description = section.type === "about-me" ? profile.bio : `${section.label} from ${profile.name}'s professional profile.`;
    return {
        title: `${section.label} | ${profile.name}`,
        description,
        alternates: { canonical },
        openGraph: {
            type: "profile",
            url: canonical,
            title: `${section.label} | ${profile.name}`,
            description
        }
    };
}
export default async function PublicSectionPage({ params }: any) {
    const { slug, section: sectionId } = await params;
    const resolved = await resolveRequestedSection(slug, sectionId, true);
    if (!resolved) notFound();
    const { profile, cardId, section } = resolved;
    const isOwner = cardId ? matchesOwnerCard((await getOptionalOwnerPageSession())?.cardId, cardId) : false;
    return <PublicSectionView profile={profile} section={section} isOwner={isOwner} />;
}
