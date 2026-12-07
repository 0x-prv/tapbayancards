import { NextRequest, NextResponse } from "next/server";
import { getCardBySlug } from "@/lib/db/cards";
import { getProfileBySlug } from "@/lib/db/profiles";
import { listPublicGalleryAlbums, listPublicGalleryPhotos } from "@/lib/db/gallery";
import { isProfileSectionEnabled } from "@/lib/profile-sections";
import { OWNER_NO_STORE_HEADERS } from "@/lib/auth/owner-guard";

type RouteContext = { params: Promise<{ slug: string; albumId: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const { slug, albumId } = await context.params;
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(slug) || !/^[A-Za-z0-9_-]{1,80}$/.test(albumId)) return NextResponse.json({ success: false }, { status: 404, headers: OWNER_NO_STORE_HEADERS });
  const profile = await getProfileBySlug(slug).catch(() => null);
  const card = await getCardBySlug(slug).catch(() => null);
  if (!profile || !card || card.id !== profile.cardId || card.status !== "active" || !isProfileSectionEnabled(profile, "gallery")) return NextResponse.json({ success: false }, { status: 404, headers: OWNER_NO_STORE_HEADERS });
  const params = request.nextUrl.searchParams;
  const offsetValue = Number(params.get("offset") ?? "0");
  if (!Number.isInteger(offsetValue) || offsetValue < 0 || offsetValue > 100) return NextResponse.json({ success: false }, { status: 400, headers: OWNER_NO_STORE_HEADERS });
  const albums = await listPublicGalleryAlbums(card.id).catch(() => null);
  if (!albums?.some((album) => album.id === albumId && album.photoCount > 0)) return NextResponse.json({ success: false }, { status: 404, headers: OWNER_NO_STORE_HEADERS });
  const photos = await listPublicGalleryPhotos(card.id, albumId, offsetValue, 24).catch(() => null);
  if (!photos) return NextResponse.json({ success: false }, { status: 404, headers: OWNER_NO_STORE_HEADERS });
  return NextResponse.json({ success: true, photos, nextOffset: photos.length === 24 && offsetValue + 24 < 100 ? offsetValue + 24 : null }, { headers: { ...OWNER_NO_STORE_HEADERS, "Cache-Control": "public, max-age=60, s-maxage=300" } });
}
