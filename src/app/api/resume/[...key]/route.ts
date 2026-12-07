import { NextRequest, NextResponse } from "next/server";
import { requireOwnerRequest } from "@/lib/auth/owner-guard";
import { getCardById } from "@/lib/db/cards";
import { MissingD1BindingError } from "@/lib/db/client";
import { getProfileBySlug } from "@/lib/db/profiles";
import { getMediaObject } from "@/lib/storage/r2";
import { MissingR2BindingError } from "@/lib/storage/r2";
import { isProfileSectionEnabled } from "@/lib/profile-sections";

const PRIVATE_HEADERS = { "Cache-Control": "private, no-store, max-age=0", Pragma: "no-cache", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", Vary: "Cookie" };
type RouteContext = { params: Promise<{ key: string[] }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const { key: segments } = await context.params;
  if (segments.length !== 2 || segments[0] !== "card") return new NextResponse(null, { status: 404, headers: PRIVATE_HEADERS });
  const slug = segments[1];

  try {
    const profile = await getProfileBySlug(slug);
    const card = profile ? await getCardById(profile.cardId) : null;
    if (!card || card.status !== "active" || !profile?.resume) return new NextResponse(null, { status: 404, headers: PRIVATE_HEADERS });
    if (!profile.resume.isPublic || !isProfileSectionEnabled(profile, "resume-cv")) {
      const owner = await requireOwnerRequest(request, profile.cardId);
      if (owner instanceof NextResponse) return new NextResponse(null, { status: 404, headers: PRIVATE_HEADERS });
    }
    const object = await getMediaObject(profile.resume.storageKey);
    if (!object) return new NextResponse(null, { status: 404, headers: PRIVATE_HEADERS });
    const fileName = profile.resume.fileName.replace(/[\\"\r\n]/g, "_").slice(0, 180) || "resume.pdf";
    const disposition = request.nextUrl.searchParams.get("download") === "1" ? "attachment" : "inline";
    const headers = new Headers(PRIVATE_HEADERS);
    headers.set("Content-Type", "application/pdf");
    headers.set("Content-Disposition", `${disposition}; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`);
    headers.set("ETag", object.httpEtag);
    return new NextResponse(object.body as unknown as BodyInit, { headers });
  } catch (error) {
    if (error instanceof MissingD1BindingError || error instanceof MissingR2BindingError) return new NextResponse(null, { status: 503, headers: PRIVATE_HEADERS });
    return new NextResponse(null, { status: 500, headers: PRIVATE_HEADERS });
  }
}

