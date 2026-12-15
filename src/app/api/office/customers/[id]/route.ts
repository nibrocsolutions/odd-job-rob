import { field } from "@/lib/form";
import { officePost, redirectNotice } from "@/lib/http";
import { deleteCustomer, isUuid, updateCustomer } from "@/lib/jobs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const denied = await officePost(request);
  if (denied) return denied;
  const { id } = await context.params;
  if (!isUuid(id)) return redirectNotice(request, "/office/customers", "invalid");
  const form = await request.formData();
  const intent = field(form, "intent");
  if (intent === "delete") {
    if (field(form, "confirm") !== "yes") return redirectNotice(request, `/office/customers/${id}`, "invalid");
    const ok = await deleteCustomer(id);
    return redirectNotice(request, "/office/customers", ok ? "deleted" : "invalid");
  }
  const ok = await updateCustomer(id, {
    name: field(form, "name"),
    phone: field(form, "phone"),
    email: field(form, "email"),
    addressLine: field(form, "address_line"),
    city: field(form, "city"),
    region: field(form, "region"),
    postalCode: field(form, "postal_code"),
    notes: field(form, "notes"),
  });
  return redirectNotice(request, `/office/customers/${id}`, ok ? "saved" : "invalid");
}
