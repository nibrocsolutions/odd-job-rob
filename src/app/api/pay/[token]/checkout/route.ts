import { NextResponse } from "next/server";
import { requestOrigin, rejectCrossSite } from "@/lib/csrf";
import { redirectNotice } from "@/lib/http";
import { publicBill, startCardCheckout } from "@/lib/jobs";

export async function POST(request: Request, context: { params: Promise<{ token: string }> }) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;
  const { token } = await context.params;
  if (!/^[0-9a-f]{64}$/.test(token)) return new Response("Not found", { status: 404 });
  const bill = await publicBill(token);
  if (!bill || bill.expired) return redirectNotice(request, `/pay/${token}`, "invalid");
  const origin = requestOrigin(request);
  if (!origin) return redirectNotice(request, `/pay/${token}`, "origin");
  const result = await startCardCheckout(bill.jobId, origin, `/pay/${token}`);
  if ("error" in result) return redirectNotice(request, `/pay/${token}`, result.error);
  return NextResponse.redirect(result.url, 303);
}
