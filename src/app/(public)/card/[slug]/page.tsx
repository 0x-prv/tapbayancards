import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { getOptionalOwnerPageSession } from "@/lib/auth/owner-session";
import { getIndustryTheme } from "@/lib/themes";
import { TapbayanLogo } from "@/components/brand/tapbayan-logo";
import { buildVCardDataUrl, sanitizeVCardFilename } from "@/lib/vcard";
import { ProfileHeader } from "@/components/profile/profile-header";
import { PublicProfileView } from "@/components/profile/public-profile-view";
import { SocialLinks } from "@/components/profile/social-links";
import { ProfileSectionContent } from "@/components/profile/profile-section-content";
import { SaveContact } from "@/components/profile/save-contact";
import { LegacySectionHashRedirect } from "@/components/profile/legacy-section-hash-redirect";
import { getContactActionDestinations } from "@/lib/profile-actions";
import { getProfileIdentityLines } from "@/types/profile-identity";
import { filterPublicProfileSections, getProfileNavigationSections, isProfileSectionEnabled, matchesOwnerCard } from "@/lib/profile-sections";
import { loadPublicProfileMetadata, loadPublicProfilePage } from "@/lib/public-profile-page";
import { headers } from "next/headers";
import { recordProfileView } from "@/lib/db/profile-views";
import { ContactExchangeButton } from "@/components/profile/contact-exchange-button";
import { PaymentSheet } from "@/components/profile/payment-sheet";
import { ChristmasWelcome } from "@/components/profile/christmas-welcome";
export const dynamic = "force-dynamic";
export const revalidate = 0;
export async function generateMetadata({ params }: any) {
    const { slug } = await params;
    if (slug === "demo") {
        const canonical = new URL("/card/demo", process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").toString();
        return { title: "Marco Reyes | Professional Barber", description: "Illustrative Tapbayan Cards profile.", alternates: { canonical } };
    }
    const profile = await loadPublicProfileMetadata(slug);
    if (!profile) return { title: "Digital Business Card", description: "Digital business card profile.", robots: { index: false, follow: false } };
    const description = (isProfileSectionEnabled(profile, "about-me") ? profile.bio : "") || "Professional profile and portfolio.";
    const canonical = new URL(`/card/${encodeURIComponent(slug)}`, process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").toString();
    const pageTitle = [profile.name.trim(), getProfileIdentityLines(profile).at(-1)?.value].filter(Boolean).join(" | ") || "Digital Business Card";
    return {
        title: pageTitle,
        description,
        alternates: { canonical },
        openGraph: {
            type: "profile",
            url: canonical,
            title: pageTitle,
            description
        }
    };
}
export default async function PublicCardPage({ params }: any) {
    const { slug } = await params;
    const loaded = await loadPublicProfilePage(slug, { includeGallery: true });
    if (!loaded) {
        return <main className="public-profile-page public-profile-page--light min-h-dvh">
          <div className="public-profile-content">
            <section className="public-profile-panel public-profile-unavailable">
              <h1 className="profile-section-heading">Profile unavailable</h1>
              <p>This digital business card is not available.</p>
              <Link href="/" className="profile-primary-action profile-unavailable-link">Return to Tapbayan Cards 
                <ArrowUpRight aria-hidden="true" size={16} />
              </Link>
            </section>
          </div>
        </main>;
    }
    const profile = filterPublicProfileSections(loaded.profile, { projects: loaded.projectsAvailable, gallery: loaded.galleryAvailable });
    const sections = getProfileNavigationSections(profile, { projects: loaded.projectsAvailable, gallery: loaded.galleryAvailable });
    const theme = getIndustryTheme(profile.industry);
    const appearanceMode = profile.appearanceMode === "dark" ? "dark" : "light";
    const isOwner = loaded.cardId ? matchesOwnerCard((await getOptionalOwnerPageSession())?.cardId, loaded.cardId) : false;
    let publicViewCount;
    if (loaded.cardId && !isOwner) {
        try {
            const requestHeaders = await headers();
            const stats = await recordProfileView(loaded.cardId, { networkAddress: requestHeaders.get("cf-connecting-ip") });
            if (stats?.showProfileViews) publicViewCount = stats.totalViews;
        } catch  {
        // Counting and its read path are best-effort; public profile rendering continues.
        }
    }
    const vcardUrl = buildVCardDataUrl(profile);
    const contactActions = getContactActionDestinations(profile, vcardUrl);
    const vcardFilename = sanitizeVCardFilename(profile.name);
    return <PublicProfileView key={`${profile.slug}:${appearanceMode}`} isOwner={isOwner} slug={profile.slug} title={profile.name} appearanceMode={appearanceMode}>
      <div className="public-profile-content">
        {profile.christmasWelcome ? <ChristmasWelcome slug={profile.slug} welcome={profile.christmasWelcome} profileImageUrl={profile.profileImageUrl} /> : null}
        <ProfileHeader profile={profile} theme={theme} viewCount={publicViewCount} />
        <SocialLinks profile={profile} />
        {contactActions.some((action) => action.kind === "save") || loaded.contactExchangeEnabled || profile.receivePayments?.enabled && profile.receivePayments.methods.length > 0 ? <section
          className={`profile-quick-actions${loaded.contactExchangeEnabled ? " profile-quick-actions--exchange" : ""}${profile.receivePayments?.enabled && profile.receivePayments.methods.length ? " profile-quick-actions--payments" : ""}`}
          aria-label="Quick actions"
        >
          {contactActions.some((action) => action.kind === "save") ? <SaveContact href={vcardUrl} filename={vcardFilename} name={profile.name} /> : null}
          {loaded.contactExchangeEnabled ? <ContactExchangeButton slug={profile.slug} cardOwnerName={profile.name} /> : null}
          {profile.receivePayments?.enabled && profile.receivePayments.methods.length ? <PaymentSheet methods={profile.receivePayments.methods} /> : null}
        </section> : null}
        <ProfileSectionContent profile={profile} vcardUrl={vcardUrl} vcardFilename={vcardFilename} />
        <footer className="public-profile-footer">
          <Link href={`/card/${encodeURIComponent(profile.slug)}`} aria-label={`${profile.name} Tapbayan Cards profile`}>
            <TapbayanLogo className="h-11 w-[58px]" alt="Powered by Tapbayan Cards" appearance={appearanceMode} />
          </Link>
        </footer>
      </div>
      <LegacySectionHashRedirect slug={profile.slug} sectionIds={sections.map((section) => section.id)} />
    </PublicProfileView>;
}
