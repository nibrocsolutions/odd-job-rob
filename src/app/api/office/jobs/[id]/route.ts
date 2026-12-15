import { requestOrigin } from "@/lib/csrf";
import { formatMoney, safeEmail, zonedInputToDate } from "@/lib/format";
import { field, taxBps } from "@/lib/form";
import { officePost, redirectNotice } from "@/lib/http";
import {
  addLine,
  addNote,
  deleteJob,
  deleteLine,
  ensurePayLink,
  getJob,
  isUuid,
  recordManualPayment,
  refundPayment,
  setJobStatus,
  updateJob,
} from "@/lib/jobs";
import { dollarsToCents, parseQuantity } from "@/lib/money";
import { mailReady, sendEmail } from "@/lib/stripe";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const denied = await officePost(request);
  if (denied) return denied;
  const { id } = await context.params;
  if (!isUuid(id)) return redirectNotice(request, "/office/jobs", "invalid");
  const form = await request.formData();
  const intent = field(form, "intent");
  const back = `/office/jobs/${id}`;
  const pay = `${back}/pay`;

  if (intent === "status") {
    const ok = await setJobStatus(id, field(form, "status"));
    return redirectNotice(request, back, ok ? "saved" : "invalid");
  }
  if (intent === "details") {
    const scheduledRaw = field(form, "scheduled_start");
    const scheduled = scheduledRaw ? zonedInputToDate(scheduledRaw) : null;
    if (scheduledRaw && !scheduled) return redirectNotice(request, back, "invalid");
    const discount = dollarsToCents(field(form, "discount") || "0");
    const tax = taxBps(field(form, "tax_percent"));
    if (discount == null || tax == null) return redirectNotice(request, back, "invalid");
    const ok = await updateJob(id, {
      title: field(form, "title"),
      category: field(form, "category"),
      description: field(form, "description"),
      serviceAddress: field(form, "service_address"),
      priority: field(form, "priority"),
      scheduledStart: scheduled ? scheduled.toISOString() : null,
      customerNote: field(form, "customer_note"),
      discountCents: discount,
      taxLabor: form.get("tax_labor") != null,
      taxRateBps: tax,
    });
    return redirectNotice(request, back, ok ? "saved" : "invalid");
  }
  if (intent === "add-line") {
    const quantity = parseQuantity(field(form, "quantity"));
    const price = dollarsToCents(field(form, "unit_price"));
    if (!quantity || price == null) return redirectNotice(request, back, "invalid");
    const ok = await addLine(id, {
      kind: field(form, "kind"),
      description: field(form, "description"),
      quantity,
      unitPriceCents: price,
    });
    return redirectNotice(request, back, ok ? "saved" : "invalid");
  }
  if (intent === "delete-line") {
    const ok = await deleteLine(id, field(form, "line_id"));
    return redirectNotice(request, back, ok ? "saved" : "invalid");
  }
  if (intent === "note") {
    const ok = await addNote(id, field(form, "body"));
    return redirectNotice(request, back, ok ? "saved" : "invalid");
  }
  if (intent === "manual-payment") {
    const amount = dollarsToCents(field(form, "amount"));
    if (amount == null || amount < 1) return redirectNotice(request, pay, "invalid");
    const ok = await recordManualPayment(id, amount, field(form, "method"), field(form, "note"));
    return redirectNotice(request, pay, ok ? "paid" : "invalid");
  }
  if (intent === "refund") {
    const result = await refundPayment(id, field(form, "payment_id"));
    if (result === "stripe") return redirectNotice(request, back, "stripe-error");
    return redirectNotice(request, back, result === "ok" ? "refunded" : "invalid");
  }
  if (intent === "pay-link") {
    const token = await ensurePayLink(id);
    return redirectNotice(request, pay, token ? "pay-link" : "invalid");
  }
  if (intent === "email") {
    const email = safeEmail(field(form, "email"));
    const origin = requestOrigin(request);
    if (!email || !origin) return redirectNotice(request, pay, "invalid");
    if (!(await mailReady())) return redirectNotice(request, pay, "send-off");
    const job = await getJob(id);
    if (!job) return redirectNotice(request, pay, "invalid");
    if (job.dueCents <= 0) return redirectNotice(request, pay, "nothing-due");
    const token = await ensurePayLink(id);
    if (!token) return redirectNotice(request, pay, "invalid");
    const sent = await sendEmail(
      email,
      `Payment for ${job.number}`,
      `You can pay ${formatMoney(job.dueCents)} for ${job.number} ${job.title} here:\n\n${origin}/pay/${token}\n\nOdd Job Rob\nhttps://nibrocsolutions.com\n`,
    );
    return redirectNotice(request, pay, sent ? "sent" : "send-failed");
  }
  if (intent === "delete") {
    if (field(form, "confirm") !== "yes") return redirectNotice(request, back, "invalid");
    const ok = await deleteJob(id);
    return redirectNotice(request, "/office/jobs", ok ? "deleted" : "invalid");
  }
  return redirectNotice(request, back, "invalid");
}
