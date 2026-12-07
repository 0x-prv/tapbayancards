import { NextRequest, NextResponse } from "next/server";
import { setOwnerSessionCookie } from "@/lib/auth/owner-session";
import { OWNER_NO_STORE_HEADERS } from "@/lib/auth/owner-guard";
import { MissingD1BindingError } from "@/lib/db/client";
import { exchangeOwnerLink } from "@/lib/db/owner-links";

type RouteContext = { params: Promise<{ token: string }> };
const headers = { ...OWNER_NO_STORE_HEADERS, "Referrer-Policy": "no-referrer" };

export async function GET(request: NextRequest, context: RouteContext) {
  const { token } = await context.params;
  try {
    const owner = await exchangeOwnerLink(token);
    if (!owner) return new NextResponse("This owner link is invalid or has been revoked.", { status: 404, headers });
    const response = NextResponse.redirect(new URL(`/card/${encodeURIComponent(owner.publicSlug)}`, request.url), { status: 303, headers });
    setOwnerSessionCookie(response, owner.ownerToken, request.url);
    return response;
  } catch (error) {
    if (error instanceof MissingD1BindingError) return new NextResponse("Owner access is temporarily unavailable.", { status: 503, headers });
    return new NextResponse("Owner access is temporarily unavailable.", { status: 503, headers });
  }
}
