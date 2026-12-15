import Stripe from "stripe";
import { acceptableFromAddress, acceptableResendKey, acceptableWebhookSecret, stripeKeyMode } from "./secrets";
import { loadServiceSecret } from "./settings";

export type StripeStatus = { ok: true; testMode: boolean } | { ok: false };

export async function stripeStatus(): Promise<StripeStatus> {
  const mode = stripeKeyMode(await loadServiceSecret("STRIPE_SECRET_KEY"));
  if (mode === "off") return { ok: false };
  return { ok: true, testMode: mode === "test" };
}

export async function stripeClient(): Promise<Stripe | null> {
  const key = await loadServiceSecret("STRIPE_SECRET_KEY");
  if (stripeKeyMode(key) === "off") return null;
  return new Stripe(key);
}

export function stripeCheckoutUrl(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.hostname !== "checkout.stripe.com") return null;
    return url.toString();
  } catch {
    return null;
  }
}

export async function readWebhookEvent(
  payload: string,
  signature: string,
): Promise<{ ok: true; event: Stripe.Event } | { ok: false; status: 400 | 503 }> {
  const secret = await loadServiceSecret("STRIPE_WEBHOOK_SECRET");
  const client = await stripeClient();
  if (!client || !acceptableWebhookSecret(secret)) return { ok: false, status: 503 };
  try {
    return { ok: true, event: client.webhooks.constructEvent(payload, signature, secret) };
  } catch {
    return { ok: false, status: 400 };
  }
}

export async function mailReady(): Promise<boolean> {
  const key = await loadServiceSecret("RESEND_API_KEY");
  const from = await loadServiceSecret("RESEND_FROM");
  return acceptableResendKey(key) && acceptableFromAddress(from);
}

export async function sendEmail(to: string, subject: string, text: string): Promise<boolean> {
  const key = await loadServiceSecret("RESEND_API_KEY");
  const from = await loadServiceSecret("RESEND_FROM");
  if (!acceptableResendKey(key) || !acceptableFromAddress(from)) return false;
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from, to: [to], subject, text }),
    });
    return response.ok;
  } catch {
    return false;
  }
}
