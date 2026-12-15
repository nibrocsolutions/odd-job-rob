import { NextResponse } from "next/server";
import { cookieSecure, passwordConfigured, sessionCookie, startSession } from "@/lib/auth";
import { rejectCrossSite } from "@/lib/csrf";
import { field } from "@/lib/form";
import { redirectNotice } from "@/lib/http";
import { acceptableOfficePassword } from "@/lib/password";
import { claimOfficePassword } from "@/lib/settings";

export async function POST(request: Request) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;
  if (await passwordConfigured()) return redirectNotice(request, "/office/login", "password-taken");
  const form = await request.formData();
  const password = field(form, "password").trim();
  const confirm = field(form, "confirm").trim();
  if (password !== confirm) return redirectNotice(request, "/office/login", "password-mismatch");
  if (!acceptableOfficePassword(password)) return redirectNotice(request, "/office/login", "invalid");
  const claimed = await claimOfficePassword(password);
  if (claimed === "limited") return redirectNotice(request, "/office/login", "too-many");
  if (claimed !== "ok") return redirectNotice(request, "/office/login", "password-taken");
  const token = await startSession();
  const response = redirectNotice(request, "/office/admin", "unlocked");
  response.headers.append("set-cookie", sessionCookie(token, cookieSecure(request)));
  return response;
}

export function GET(request: Request) {
  return NextResponse.redirect(new URL("/office/login", request.url), 303);
}
