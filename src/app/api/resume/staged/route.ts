import { NextRequest, NextResponse } from "next/server";
import { requireOwnerRequest } from "@/lib/auth/owner-guard";
import { MissingD1BindingError } from "@/lib/db/client";
import { getProfileByCardId } from "@/lib/db/profiles";
import { deleteMediaObject, parseMediaKey, MissingR2BindingError } from "@/lib/storage/r2";
import { readBoundedJson } from "@/lib/security/bounded-json";

const HEADERS = { "Cache-Control": "no-store, max-age=0", Pragma: "no-cache", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" };

export async function DELETE(request: NextRequest) {
  const owner = await requireOwnerRequest(request);
  if (owner instanceof NextResponse) return owner;
  const bounded = await readBoundedJson(request, 2_048);
  const body = bounded.ok ? bounded.value as { storageKey?: unknown } | null : null;
  if (!bounded.ok) return NextResponse.json({ success: false, error: "Invalid résumé reference." }, { status: bounded.tooLarge ? 413 : 400, headers: HEADERS });
  const storageKey = typeof body?.storageKey === "string" ? body.storageKey : "";
  const parsed = parseMediaKey(storageKey);
  if (!parsed || parsed.kind !== "resume" || parsed.cardId !== owner.cardId) return NextResponse.json({ success: false, error: "Invalid résumé reference." }, { status: 400, headers: HEADERS });
  try {
    const profile = await getProfileByCardId(owner.cardId);
    if (profile?.resume?.storageKey === storageKey) return NextResponse.json({ success: false, error: "Published résumé files are removed after profile changes are saved." }, { status: 409, headers: HEADERS });
    await deleteMediaObject(storageKey);
    return NextResponse.json({ success: true }, { headers: HEADERS });
  } catch (error) {
    if (error instanceof MissingD1BindingError || error instanceof MissingR2BindingError) return NextResponse.json({ success: false, error: "Résumé service unavailable." }, { status: 503, headers: HEADERS });
    return NextResponse.json({ success: false, error: "Unable to remove staged résumé." }, { status: 500, headers: HEADERS });
  }
}
