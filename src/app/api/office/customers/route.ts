import { field } from "@/lib/form";
import { officePost, redirectNotice } from "@/lib/http";
import { createCustomer } from "@/lib/jobs";

export async function POST(request: Request) {
  const denied = await officePost(request);
  if (denied) return denied;
  const form = await request.formData();
  const id = await createCustomer({
    name: field(form, "name"),
    phone: field(form, "phone"),
    email: field(form, "email"),
    addressLine: field(form, "address_line"),
    city: field(form, "city"),
    region: field(form, "region"),
    postalCode: field(form, "postal_code"),
    notes: field(form, "notes"),
  });
  if (!id) return redirectNotice(request, "/office/customers/new", "invalid");
  return redirectNotice(request, `/office/customers/${id}`, "saved");
}
