import Stripe from "stripe";

export type StripeStatus = { ok: true; testMode: boolean } | { ok: false };

export function stripeStatus(): StripeStatus {
  const key = process.env.STRIPE_SECRET_KEY?.trim() ?? "";
  const live = key.startsWith("sk_live_") || key.startsWith("rk_live_");
  const test = key.startsWith("sk_test_") || key.startsWith("rk_test_");
  if (!live && !test) return { ok: false };
  return { ok: true, testMode: test };
}

export function stripeClient(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY?.trim() ?? "";
  if (!stripeStatus().ok) return null;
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

export function readWebhookEvent(
  payload: string,
  signature: string,
): { ok: true; event: Stripe.Event } | { ok: false; status: 400 | 503 } {
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim() ?? "";
  const client = stripeClient();
  if (!client || !secret.startsWith("whsec_")) return { ok: false, status: 503 };
  try {
    return { ok: true, event: client.webhooks.constructEvent(payload, signature, secret) };
  } catch {
    return { ok: false, status: 400 };
  }
}

export function mailReady(): boolean {
  const key = process.env.RESEND_API_KEY?.trim() ?? "";
  const from = process.env.RESEND_FROM?.trim() ?? "";
  return key.startsWith("re_") && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(from) && from.length < 200;
}

export async function sendEmail(to: string, subject: string, text: string): Promise<boolean> {
  if (!mailReady()) return false;
  const key = process.env.RESEND_API_KEY?.trim() ?? "";
  const from = process.env.RESEND_FROM?.trim() ?? "";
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
