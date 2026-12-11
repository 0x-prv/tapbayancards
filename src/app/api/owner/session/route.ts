import { NextRequest, NextResponse } from "next/server";
import { requireOwnerRequest, OWNER_NO_STORE_HEADERS } from "@/lib/auth/owner-guard";
import { getProfileByCardId } from "@/lib/db/profiles";
import { listSocialLinks } from "@/lib/db/social-links";

export async function GET(request: NextRequest) {
  const session = await requireOwnerRequest(request); if (session instanceof NextResponse) return session;
  const profile = await getProfileByCardId(session.cardId); if (!profile) return NextResponse.json({ success: false, error: "Owner profile is not available." }, { status: 404, headers: OWNER_NO_STORE_HEADERS });

  // The response is an allowlist, not the row: the profile's primary key and
  // its card id stay server-side, and the resume crosses without its R2 key,
  // which is the only credential needed to read the file.
  const safeResume = profile.resume
    ? { fileName: profile.resume.fileName, title: profile.resume.title, isPublic: profile.resume.isPublic }
    : null;

  const ownerProfile = {
    slug: profile.slug,
    name: profile.name,
    title: profile.title,
    business: profile.business,
    identity: profile.identity,
    bio: profile.bio,
    phone: profile.phone,
    email: profile.email,
    industry: profile.industry,
    profileImageUrl: profile.profileImageUrl,
    profileImageAdjustment: profile.profileImageAdjustment,
    profilePhotoStyle: profile.profilePhotoStyle,
    profilePhotoShape: profile.profilePhotoShape,
    profilePhotoSoftFade: profile.profilePhotoSoftFade,
    coverImageUrl: profile.coverImageUrl,
    coverImageAdjustment: profile.coverImageAdjustment,
    professionCover: profile.professionCover,
    appearanceMode: profile.appearanceMode,
    sectionsConfig: profile.sectionsConfig,
    sectionContent: profile.sectionContent,
    skills: profile.skills,
    certifications: profile.certifications,
    businessName: profile.businessName,
    businessDescription: profile.businessDescription,
    businessLogoUrl: profile.businessLogoUrl,
    businessWebsite: profile.businessWebsite,
    businessServices: profile.businessServices,
    businessLinks: profile.businessLinks,
    receivePayments: profile.receivePayments,
    contactExchangeEnabled: profile.contactExchangeEnabled,
    songOnRepeat: profile.songOnRepeat,
    profileStatus: profile.profileStatus,
    ctaLabel: profile.ctaLabel,
    ctaUrl: profile.ctaUrl,
    updatedAt: profile.updatedAt,
  };

  return NextResponse.json(
    { success: true, session: { expiresAt: session.expiresAt }, profile: { ...ownerProfile, resume: safeResume }, socialLinks: await listSocialLinks(profile.id) },
    { headers: OWNER_NO_STORE_HEADERS },
  );
}
