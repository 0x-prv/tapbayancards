import { NextResponse } from "next/server";

function notImplemented() {
  return NextResponse.json(
    { success: false, error: "This API endpoint is not implemented yet.", },
    { status: 501, headers: { "Cache-Control": "no-store", }, }
  );
}

export const GET = notImplemented;
export const POST = notImplemented;
export const PUT = notImplemented;
export const PATCH = notImplemented;
export const DELETE = notImplemented;
