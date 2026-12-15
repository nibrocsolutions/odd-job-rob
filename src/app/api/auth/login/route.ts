import { NextResponse } from "next/server";
import { checkOfficePassword, cookieSecure, sessionCookie, startSession } from "@/lib/auth";
import { rejectCrossSite } from "@/lib/csrf";
import { field } from "@/lib/form";
import { redirectNotice } from "@/lib/http";

export async function POST(request: Request) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;
  const form = await request.formData();
  const password = field(form, "password");
  if (password.length > 200) return redirectNotice(request, "/office/login", "bad-password");
  const matched = await checkOfficePassword(password);
  if (matched === "unset") return redirectNotice(request, "/office/login", "no-password");
  if (matched !== "ok") return redirectNotice(request, "/office/login", "bad-password");
  const token = await startSession();
  const response = redirectNotice(request, "/office", "unlocked");
  response.headers.append("set-cookie", sessionCookie(token, cookieSecure(request)));
  return response;
}

export function GET(request: Request) {
  return NextResponse.redirect(new URL("/office/login", request.url), 303);
}
