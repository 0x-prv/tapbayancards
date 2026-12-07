import { NextRequest, NextResponse } from "next/server";
import { isSameOriginRequest } from "@/lib/auth/csrf";
import { getEnabledContactExchangeCardId, submitContactLead } from "@/lib/db/contact-exchange";
import { readBoundedJson } from "@/lib/security/bounded-json";
import { contactSubmissionSchema } from "@/lib/validation/contact-exchange";

const PRIVATE_HEADERS = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" };
type RouteContext = { params: Promise<{ slug: string }> };

export async function POST(request: NextRequest, { params }: RouteContext) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ success: false, error: "Request origin was rejected." }, { status: 403, headers: PRIVATE_HEADERS });
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return NextResponse.json({ success: false, error: "Send the contact form as JSON." }, { status: 415, headers: PRIVATE_HEADERS });
  const parsedBody = await readBoundedJson(request, 8_192);
  if (!parsedBody.ok) return NextResponse.json({ success: false, error: parsedBody.tooLarge ? "Contact form is too large." : "Enter valid contact details and try again." }, { status: parsedBody.tooLarge ? 413 : 400, headers: PRIVATE_HEADERS });
  const parsed = contactSubmissionSchema.safeParse(parsedBody.value);
  if (!parsed.success) return NextResponse.json({ success: false, error: parsed.error.issues[0]?.message ?? "Check the contact form and try again." }, { status: 400, headers: PRIVATE_HEADERS });

  // Quietly accept the hidden honeypot without storing or rate-limiting bot content.
  if (parsed.data.website.trim()) return NextResponse.json({ success: true }, { status: 202, headers: PRIVATE_HEADERS });
  const { slug } = await params;
  let cardId: string | null;
  try { cardId = await getEnabledContactExchangeCardId(slug); }
  catch { return NextResponse.json({ success: false, error: "Contact Exchange is temporarily unavailable. Please try again later." }, { status: 503, headers: PRIVATE_HEADERS }); }
  if (!cardId) return NextResponse.json({ success: false, error: "Contact Exchange is not accepting messages for this profile." }, { status: 404, headers: PRIVATE_HEADERS });

  try {
    const result = await submitContactLead({ ...parsed.data, cardId, networkAddress: request.headers.get("cf-connecting-ip") });
    if (result === "disabled") return NextResponse.json({ success: false, error: "Contact Exchange is not accepting messages for this profile." }, { status: 404, headers: PRIVATE_HEADERS });
    if (result === "capacity") return NextResponse.json({ success: false, error: "This profile cannot accept new messages right now." }, { status: 429, headers: { ...PRIVATE_HEADERS, "Retry-After": "600" } });
    if (result === "rate-limited") return NextResponse.json({ success: false, error: "Too many messages were sent from this network. Please try again in a few minutes." }, { status: 429, headers: { ...PRIVATE_HEADERS, "Retry-After": "600" } });
    return NextResponse.json({ success: true }, { status: result === "created" ? 201 : 200, headers: PRIVATE_HEADERS });
  } catch {
    return NextResponse.json({ success: false, error: "Contact Exchange is temporarily unavailable. Please try again later." }, { status: 503, headers: PRIVATE_HEADERS });
  }
}
