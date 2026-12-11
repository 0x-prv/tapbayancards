import { NextRequest, NextResponse } from "next/server";
import { requireOwnerRequest, OWNER_NO_STORE_HEADERS } from "@/lib/auth/owner-guard";
import { deleteReview, setReviewStatus } from "@/lib/db/reviews";
import { readBoundedJson } from "@/lib/security/bounded-json";
import { reviewIdSchema, reviewModerationSchema } from "@/lib/validation/reviews";
import { REVIEW_APPROVED_LIMIT } from "@/types/reviews";

type RouteContext = { params: Promise<{ reviewId: string }> };
const notFound = () => NextResponse.json({ success: false, error: "Review not found." }, { status: 404, headers: OWNER_NO_STORE_HEADERS });

async function getReviewId(context: RouteContext): Promise<string | null> {
  const { reviewId } = await context.params;
  return reviewIdSchema.safeParse(reviewId).success ? reviewId : null;
}

// Every query is scoped to the session's card, so an owner can only moderate
// reviews left on their own card.
export async function PATCH(request: NextRequest, context: RouteContext) {
  const session = await requireOwnerRequest(request);
  if (session instanceof NextResponse) return session;
  const reviewId = await getReviewId(context);
  if (!reviewId) return notFound();
  const input = await readBoundedJson(request, 1_024);
  const parsed = input.ok ? reviewModerationSchema.safeParse(input.value) : null;
  if (!parsed?.success) return NextResponse.json({ success: false, error: "Choose approve or reject." }, { status: !input.ok && input.tooLarge ? 413 : 400, headers: OWNER_NO_STORE_HEADERS });
  try {
    const result = await setReviewStatus({ cardId: session.cardId, reviewId, status: parsed.data.status });
    if (result === "not-found") return notFound();
    if (result === "limit") return NextResponse.json({ success: false, error: `You can show up to ${REVIEW_APPROVED_LIMIT} approved reviews. Reject or delete one first.` }, { status: 409, headers: OWNER_NO_STORE_HEADERS });
    return NextResponse.json({ success: true, status: parsed.data.status }, { headers: OWNER_NO_STORE_HEADERS });
  } catch {
    return NextResponse.json({ success: false, error: "Review could not be updated." }, { status: 503, headers: OWNER_NO_STORE_HEADERS });
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const session = await requireOwnerRequest(request);
  if (session instanceof NextResponse) return session;
  const reviewId = await getReviewId(context);
  if (!reviewId) return notFound();
  try {
    return (await deleteReview({ cardId: session.cardId, reviewId })) ? NextResponse.json({ success: true }, { headers: OWNER_NO_STORE_HEADERS }) : notFound();
  } catch {
    return NextResponse.json({ success: false, error: "Review could not be deleted." }, { status: 503, headers: OWNER_NO_STORE_HEADERS });
  }
}
