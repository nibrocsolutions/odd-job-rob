import { imageType, MAX_PHOTO_BYTES } from "@/lib/image";
import { field } from "@/lib/form";
import { sql } from "@/lib/db";
import { officePost, redirectNotice } from "@/lib/http";

export async function POST(request: Request) {
  const denied = await officePost(request);
  if (denied) return denied;
  const form = await request.formData();
  if (field(form, "intent") === "clear") {
    await sql("update shop set photo = null, photo_type = null, updated_at = now() where id = 1");
    return redirectNotice(request, "/office/profile", "saved");
  }
  const file = form.get("photo");
  if (!(file instanceof File)) return redirectNotice(request, "/office/profile", "photo-type");
  if (file.size > MAX_PHOTO_BYTES) return redirectNotice(request, "/office/profile", "photo-size");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.byteLength > MAX_PHOTO_BYTES) return redirectNotice(request, "/office/profile", "photo-size");
  const type = imageType(bytes);
  if (!type) return redirectNotice(request, "/office/profile", "photo-type");
  await sql("update shop set photo = $1, photo_type = $2, updated_at = now() where id = 1", [Buffer.from(bytes), type]);
  return redirectNotice(request, "/office/profile", "saved");
}
