import { NextResponse } from "next/server";
import { officeOpen } from "./auth";
import { rejectCrossSite } from "./csrf";

const JOB_PATH = /^\/office\/jobs\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:\/pay)?$/i;
const PAY_PATH = /^\/pay\/[0-9a-f]{64}$/;

export function redirectNotice(request: Request, path: string, notice?: string): NextResponse {
  const url = new URL(path, request.url);
  if (notice) url.searchParams.set("notice", notice);
  return NextResponse.redirect(url, 303);
}

export function safeNextPath(value: string): string | null {
  if (JOB_PATH.test(value) || PAY_PATH.test(value)) return value;
  return null;
}

export async function officePost(request: Request): Promise<NextResponse | null> {
  const blocked = rejectCrossSite(request);
  if (blocked) return new NextResponse(blocked.body, { status: 403 });
  const gate = await officeOpen(request);
  if (!gate.ok) return redirectNotice(request, "/office/login", "needed");
  return null;
}
