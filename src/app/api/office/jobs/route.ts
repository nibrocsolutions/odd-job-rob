import { zonedInputToDate } from "@/lib/format";
import { field } from "@/lib/form";
import { redirectNotice, officePost } from "@/lib/http";
import { createCustomer, createJob, isUuid } from "@/lib/jobs";
import { allowed, CATEGORIES, PRIORITIES, STATUSES } from "@/lib/labels";

export async function POST(request: Request) {
  const denied = await officePost(request);
  if (denied) return denied;
  const form = await request.formData();
  const existing = field(form, "customer_id");
  let customerId = isUuid(existing) ? existing : "";
  if (!customerId) {
    const created = await createCustomer({
      name: field(form, "customer_name"),
      phone: field(form, "phone"),
      email: field(form, "email"),
    });
    if (!created) return redirectNotice(request, "/office/jobs/new", "invalid");
    customerId = created;
  }
  const category = field(form, "category");
  const status = field(form, "status") || "inquiry";
  const priority = field(form, "priority") || "normal";
  if (!allowed(category, CATEGORIES) || !allowed(status, STATUSES) || !allowed(priority, PRIORITIES)) {
    return redirectNotice(request, "/office/jobs/new", "invalid");
  }
  const scheduledRaw = field(form, "scheduled_start");
  const scheduled = scheduledRaw ? zonedInputToDate(scheduledRaw) : null;
  if (scheduledRaw && !scheduled) return redirectNotice(request, "/office/jobs/new", "invalid");
  const id = await createJob({
    customerId,
    title: field(form, "title"),
    category,
    description: field(form, "description"),
    serviceAddress: field(form, "service_address"),
    status,
    priority,
    scheduledStart: scheduled ? scheduled.toISOString() : null,
    customerNote: field(form, "customer_note"),
    source: "office",
  });
  if (!id) return redirectNotice(request, "/office/jobs/new", "invalid");
  return redirectNotice(request, `/office/jobs/${id}`, "saved");
}
