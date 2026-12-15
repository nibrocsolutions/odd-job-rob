import { rejectCrossSite } from "@/lib/csrf";
import { field } from "@/lib/form";
import { cleanText, safeEmail } from "@/lib/format";
import { redirectNotice } from "@/lib/http";
import { countRecentInquiries, createCustomer, createJob } from "@/lib/jobs";
import { allowed, CATEGORIES } from "@/lib/labels";

export async function POST(request: Request) {
  const blocked = rejectCrossSite(request);
  if (blocked) return blocked;
  const form = await request.formData();
  if (field(form, "company_website").trim()) {
    return redirectNotice(request, "/contact", "contact-sent");
  }
  if ((await countRecentInquiries()) >= 8) {
    return redirectNotice(request, "/contact", "too-many");
  }
  const name = cleanText(field(form, "name"), 120);
  const phone = cleanText(field(form, "phone"), 40);
  const email = safeEmail(field(form, "email"));
  const category = field(form, "category");
  const message = cleanText(field(form, "message"), 2000);
  const address = cleanText(field(form, "address"), 300);
  if (!name || !message || !allowed(category, CATEGORIES) || (!phone && !email)) {
    return redirectNotice(request, "/contact", "invalid");
  }
  const customerId = await createCustomer({ name, phone, email, addressLine: address });
  if (!customerId) return redirectNotice(request, "/contact", "invalid");
  const jobId = await createJob({
    customerId,
    title: message.slice(0, 140),
    category,
    description: message,
    serviceAddress: address,
    status: "inquiry",
    priority: "normal",
    scheduledStart: null,
    customerNote: "",
    source: "contact",
  });
  if (!jobId) return redirectNotice(request, "/contact", "invalid");
  return redirectNotice(request, "/contact", "contact-sent");
}
