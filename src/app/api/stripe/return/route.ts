import { NextResponse } from "next/server";
import { confirmCheckoutSession } from "@/lib/jobs";
import { safeNextPath } from "@/lib/http";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const sessionId = url.searchParams.get("session_id") ?? "";
  const next = safeNextPath(url.searchParams.get("next") ?? "") ?? "/";
  const result = await confirmCheckoutSession(sessionId);
  const notice = result === "paid" ? "card-paid" : result === "off" ? "stripe-off" : "card-pending";
  const dest = new URL(next, request.url);
  dest.searchParams.set("notice", notice);
  return NextResponse.redirect(dest, 303);
}
