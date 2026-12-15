import { NextResponse } from "next/server";
import { requestOrigin } from "@/lib/csrf";
import { officePost, redirectNotice } from "@/lib/http";
import { isUuid, startCardCheckout } from "@/lib/jobs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const denied = await officePost(request);
  if (denied) return denied;
  const { id } = await context.params;
  const pay = `/office/jobs/${id}/pay`;
  if (!isUuid(id)) return redirectNotice(request, "/office/jobs", "invalid");
  const origin = requestOrigin(request);
  if (!origin) return redirectNotice(request, pay, "origin");
  const result = await startCardCheckout(id, origin, pay);
  if ("error" in result) return redirectNotice(request, pay, result.error);
  return NextResponse.redirect(result.url, 303);
}
