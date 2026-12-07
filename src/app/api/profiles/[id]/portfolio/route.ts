import { NextRequest, NextResponse } from "next/server";
import { requireOwnerRequest } from "@/lib/auth/owner-guard";
import { MissingD1BindingError } from "@/lib/db/client";
import { listPortfolioProjects } from "@/lib/db/portfolio";
import { getProfileById } from "@/lib/db/profiles";
import { isProfileSectionEnabled } from "@/lib/profile-sections";
import { PUBLIC_JSON_HEADERS } from "@/lib/security/headers";

type RouteContext = { params: Promise<{ id: string }> };

// Portfolio projects are published by the owner profile save, which commits the
// projects, their images and the staged media together. These routes stay
// read-only so a direct call cannot publish media the profile save has not
// committed.
const WRITE_BLOCKED = "Portfolio edits must be saved with the owner profile.";

function writeBlocked() {
  return NextResponse.json({ success: false, error: WRITE_BLOCKED }, { status: 405, headers: PUBLIC_JSON_HEADERS });
}

export async function GET(request: NextRequest, context: RouteContext) {
  const { id } = await context.params;

  try {
    const profile = await getProfileById(id);
    if (!profile) return NextResponse.json({ success: false, error: "Profile not found." }, { status: 404, headers: PUBLIC_JSON_HEADERS });

    const owner = await requireOwnerRequest(request, profile.cardId);
    const isOwner = !(owner instanceof NextResponse);
    const projectsEnabled = isProfileSectionEnabled(profile, "projects");

    // A hidden section stays hidden from the public, while the owner keeps
    // access so the editor can still load what it is about to show again.
    if (!projectsEnabled && !isOwner) return NextResponse.json({ success: true, projects: [] }, { headers: PUBLIC_JSON_HEADERS });

    const projects = await listPortfolioProjects(profile.id);
    return NextResponse.json({ success: true, projects }, { headers: PUBLIC_JSON_HEADERS });
  } catch (error) {
    if (error instanceof MissingD1BindingError) {
      return NextResponse.json({ success: false, error: "Database is unavailable." }, { status: 503, headers: PUBLIC_JSON_HEADERS });
    }
    return NextResponse.json({ success: false, error: "Could not load portfolio projects." }, { status: 500, headers: PUBLIC_JSON_HEADERS });
  }
}

export const POST = writeBlocked;
export const PUT = writeBlocked;
export const PATCH = writeBlocked;
export const DELETE = writeBlocked;
