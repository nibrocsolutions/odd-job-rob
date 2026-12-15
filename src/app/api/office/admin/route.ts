import { field } from "@/lib/form";
import { officePost, redirectNotice } from "@/lib/http";
import { saveConnections } from "@/lib/settings";

export async function POST(request: Request) {
  const denied = await officePost(request);
  if (denied) return denied;
  const form = await request.formData();
  const result = await saveConnections({
    password: field(form, "password"),
    confirm: field(form, "confirm"),
    clearPassword: field(form, "clear_password") === "yes",
    stripeKey: field(form, "stripe_secret_key"),
    clearStripe: field(form, "clear_stripe") === "yes",
    webhookSecret: field(form, "stripe_webhook_secret"),
    clearWebhook: field(form, "clear_webhook") === "yes",
    resendKey: field(form, "resend_api_key"),
    clearResend: field(form, "clear_resend") === "yes",
    fromAddress: field(form, "resend_from"),
  });
  if (result === "mismatch") return redirectNotice(request, "/office/admin", "password-mismatch");
  if (result !== "ok") return redirectNotice(request, "/office/admin", "invalid");
  return redirectNotice(request, "/office/admin", "saved");
}
