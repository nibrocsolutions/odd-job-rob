import { clearSessionCookie, cookieSecure, endSession } from "@/lib/auth";
import { redirectNotice } from "@/lib/http";
import { officePost } from "@/lib/http";

export async function POST(request: Request) {
  const denied = await officePost(request);
  if (denied) return denied;
  await endSession(request);
  const response = redirectNotice(request, "/office/login");
  response.headers.append("set-cookie", clearSessionCookie(cookieSecure(request)));
  return response;
}
