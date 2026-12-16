import { OwnerDashboard } from "@/components/owner/owner-dashboard";
import { resolveEditorDestination } from "@/components/owner/owner-types";
import { redirect } from "next/navigation";
import { getOwnerPageSession } from "@/lib/auth/owner-session";
import { getProfileByCardId } from "@/lib/db/profiles";
import { getCardById } from "@/lib/db/cards";
import { listSocialLinks } from "@/lib/db/social-links";
import { listPortfolioProjects } from "@/lib/db/portfolio";
import { isSocialPlatform } from "@/types/social";
import { countUnreadContactLeads } from "@/lib/db/contact-exchange";
import { listOwnerGallery } from "@/lib/db/gallery";
export default async function MyCardPage({ searchParams }: { searchParams: Promise<{ section?: string | string[] }> }) {
    const session = await getOwnerPageSession();
    if (!session) redirect("/");
    const [profile, card] = await Promise.all([
        getProfileByCardId(session.cardId),
        getCardById(session.cardId)
    ]);
    if (!profile || !card?.publicSlug || card.status !== "active") redirect("/");
    const [socialRows, portfolioRows, gallery, query, unreadLeadCount] = await Promise.all([
        listSocialLinks(profile.id),
        listPortfolioProjects(profile.id),
        listOwnerGallery(session.cardId),
        searchParams,
        countUnreadContactLeads(session.cardId)
    ]);
    const rawSection = Array.isArray(query.section) ? query.section[0] : query.section;
    const initialDestination = resolveEditorDestination(rawSection);
    const publicProfile = {
        slug: card.publicSlug,
        name: profile.name,
        title: profile.title,
        business: profile.business,
        identity: profile.identity,
        bio: profile.bio,
        phone: profile.phone,
        email: profile.email,
        industry: profile.industry,
        profileImageUrl: profile.profileImageUrl ?? undefined,
        profileImageAdjustment: profile.profileImageAdjustment,
        profilePhotoStyle: profile.profilePhotoStyle,
        profilePhotoShape: profile.profilePhotoShape,
        profilePhotoSoftFade: profile.profilePhotoSoftFade,
        coverImageUrl: profile.coverImageUrl ?? undefined,
        coverImageAdjustment: profile.coverImageAdjustment,
        professionCover: profile.professionCover,
        sectionsConfig: profile.sectionsConfig,
        sectionContent: profile.sectionContent,
        appearanceMode: profile.appearanceMode,
        skills: profile.skills,
        certifications: profile.certifications,
        businessName: profile.businessName,
        businessDescription: profile.businessDescription,
        businessLogoUrl: profile.businessLogoUrl ?? undefined,
        businessWebsite: profile.businessWebsite ?? undefined,
        businessServices: profile.businessServices,
        businessLinks: profile.businessLinks,
        receivePayments: profile.receivePayments,
        christmas: profile.christmas,
        socials: socialRows.flatMap((item) => isSocialPlatform(item.platform) ? [
                { platform: item.platform, url: item.url, enabled: item.enabled }
            ] : []),
        portfolio: portfolioRows.map((project) => ({
                id: project.id,
                title: project.title,
                category: project.category,
                description: project.description,
                projectDate: project.projectDate ?? undefined,
                externalUrl: project.externalUrl ?? undefined,
                featured: project.featured,
                sortOrder: project.sortOrder,
                images: project.images.map((image) => ({ id: image.id, imageUrl: image.imageUrl ?? undefined, alt: image.altText, sortOrder: image.sortOrder, adjustment: image.adjustment, storageKey: image.storageKey })),
                imageUrl: project.images[0]?.imageUrl ?? undefined,
                alt: project.images[0]?.altText
            })),
        cta: profile.ctaLabel && profile.ctaUrl ? { label: profile.ctaLabel, url: profile.ctaUrl } : undefined
    };
    return <OwnerDashboard
      cardId={session.cardId}
      profileUpdatedAt={profile.updatedAt}
      profile={publicProfile}
      ownerResume={profile.resume ?? undefined}
      initialGallery={gallery}
      initialSection={initialDestination.category}
      initialContentSection={initialDestination.contentId}
      cardStatus={card.status}
      contactExchangeEnabled={profile.contactExchangeEnabled === true}
      unreadLeadCount={unreadLeadCount}
    />;
}
