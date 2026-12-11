import { NextRequest, NextResponse } from "next/server";
import { isSameOriginRequest } from "@/lib/auth/csrf";
import { getReviewsCardIdBySlug, submitReview } from "@/lib/db/reviews";
import { readBoundedJson } from "@/lib/security/bounded-json";
import { reviewSubmissionSchema } from "@/lib/validation/reviews";

const PRIVATE_HEADERS = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" };
const UNAVAILABLE = "Reviews are temporarily unavailable. Please try again later.";
type RouteContext = { params: Promise<{ slug: string }> };

export async function POST(request: NextRequest, { params }: RouteContext) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ success: false, error: "Request origin was rejected." }, { status: 403, headers: PRIVATE_HEADERS });
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return NextResponse.json({ success: false, error: "Send the review as JSON." }, { status: 415, headers: PRIVATE_HEADERS });
  const parsedBody = await readBoundedJson(request, 8_192);
  if (!parsedBody.ok) return NextResponse.json({ success: false, error: parsedBody.tooLarge ? "Review is too large." : "Check your review and try again." }, { status: parsedBody.tooLarge ? 413 : 400, headers: PRIVATE_HEADERS });
  const parsed = reviewSubmissionSchema.safeParse(parsedBody.value);
  if (!parsed.success) return NextResponse.json({ success: false, error: parsed.error.issues[0]?.message ?? "Check your review and try again." }, { status: 400, headers: PRIVATE_HEADERS });

  // Quietly accept the hidden honeypot without storing bot content.
  if (parsed.data.website.trim()) return NextResponse.json({ success: true }, { status: 202, headers: PRIVATE_HEADERS });
  const { slug } = await params;
  let cardId: string | null;
  try { cardId = await getReviewsCardIdBySlug(slug); }
  catch { return NextResponse.json({ success: false, error: UNAVAILABLE }, { status: 503, headers: PRIVATE_HEADERS }); }
  if (!cardId) return NextResponse.json({ success: false, error: "This profile is not accepting reviews." }, { status: 404, headers: PRIVATE_HEADERS });

  try {
    const { name, rating, feedback, submissionKey } = parsed.data;
    const result = await submitReview({ name, rating, feedback, submissionKey, cardId, networkAddress: request.headers.get("cf-connecting-ip") });
    switch (result) {
      case "created": return NextResponse.json({ success: true }, { status: 201, headers: PRIVATE_HEADERS });
      case "duplicate": return NextResponse.json({ success: true }, { status: 200, headers: PRIVATE_HEADERS });
      case "disabled": return NextResponse.json({ success: false, error: "This profile is not accepting reviews." }, { status: 404, headers: PRIVATE_HEADERS });
      case "full": return NextResponse.json({ success: false, error: "This profile already has the maximum number of reviews." }, { status: 409, headers: PRIVATE_HEADERS });
      case "duplicate-content": return NextResponse.json({ success: false, error: "This review was already submitted." }, { status: 409, headers: PRIVATE_HEADERS });
      case "pending-exists": return NextResponse.json({ success: false, error: "A review from your network is already awaiting approval. Please wait for the owner to review it." }, { status: 429, headers: { ...PRIVATE_HEADERS, "Retry-After": "3600" } });
      case "capacity": return NextResponse.json({ success: false, error: "This profile cannot accept new reviews right now." }, { status: 429, headers: { ...PRIVATE_HEADERS, "Retry-After": "3600" } });
      case "rate-limited": return NextResponse.json({ success: false, error: "Too many reviews were sent from this network. Please try again in a few minutes." }, { status: 429, headers: { ...PRIVATE_HEADERS, "Retry-After": "600" } });
    }
  } catch (error) {
    // Name and message only: never the submitted review text.
    console.error("[reviews-submit] failed", { errorName: error instanceof Error ? error.name : "unknown", errorMessage: error instanceof Error ? error.message.slice(0, 300) : "" });
    return NextResponse.json({ success: false, error: UNAVAILABLE }, { status: 503, headers: PRIVATE_HEADERS });
  }
}
