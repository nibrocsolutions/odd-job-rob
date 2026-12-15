import { field, taxBps } from "@/lib/form";
import { officePost, redirectNotice } from "@/lib/http";
import { updateShop } from "@/lib/shop";

export async function POST(request: Request) {
  const denied = await officePost(request);
  if (denied) return denied;
  const form = await request.formData();
  const tax = taxBps(field(form, "tax_percent"));
  if (tax == null || !field(form, "business_name").trim()) {
    return redirectNotice(request, "/office/profile", "invalid");
  }
  await updateShop({
    businessName: field(form, "business_name"),
    phone: field(form, "phone"),
    email: field(form, "email"),
    address: field(form, "address"),
    serviceArea: field(form, "service_area"),
    taxRateBps: tax,
    taxLabor: form.get("tax_labor") != null,
  });
  return redirectNotice(request, "/office/profile", "saved");
}
