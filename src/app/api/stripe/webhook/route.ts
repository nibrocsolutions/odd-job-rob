import { applyCheckoutSession, closeCheckout } from "@/lib/jobs";
import { readWebhookEvent } from "@/lib/stripe";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const signature = request.headers.get("stripe-signature") ?? "";
  const payload = await request.text();
  if (payload.length > 1_000_000) return new Response("Too large", { status: 413 });
  const parsed = await readWebhookEvent(payload, signature);
  if (!parsed.ok) return new Response("Not accepted", { status: parsed.status });
  const object = parsed.event.data.object as {
    id?: string;
    payment_status?: string | null;
    amount_total?: number | null;
    payment_intent?: string | { id?: string | null } | null;
    metadata?: Record<string, string> | null;
  };
  if (
    parsed.event.type === "checkout.session.completed" ||
    parsed.event.type === "checkout.session.async_payment_succeeded"
  ) {
    await applyCheckoutSession(object);
  } else if (
    parsed.event.type === "checkout.session.expired" ||
    parsed.event.type === "checkout.session.async_payment_failed"
  ) {
    await closeCheckout(String(object.id ?? ""));
  }
  return new Response("ok");
}
