import { officePost, redirectNotice } from "@/lib/http";
import { deleteSamples } from "@/lib/jobs";

export async function POST(request: Request) {
  const denied = await officePost(request);
  if (denied) return denied;
  await deleteSamples();
  return redirectNotice(request, "/office", "samples");
}
