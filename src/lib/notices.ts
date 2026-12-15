export const NOTICES: Record<string, string> = {
  saved: "Saved.",
  unlocked: "Office unlocked on this browser.",
  needed: "Enter the office password to continue.",
  "bad-password": "That password did not match.",
  "no-password": "The office password is not set yet. Set it on this page.",
  "password-mismatch": "Those two passwords did not match.",
  "password-taken": "An office password is already set. Enter it to unlock.",
  paid: "Payment recorded.",
  refunded: "Refund recorded.",
  deleted: "Deleted.",
  "pay-link": "Pay link is ready to send.",
  sent: "Pay link emailed.",
  "send-failed": "The email did not send. Use Open in Mail instead.",
  "send-off": "Server email is not connected. Use Open in Mail, which uses the mail app on this phone.",
  "stripe-off": "Card checkout needs a Stripe secret key. Cash, check, and pay links still work.",
  "stripe-error": "Stripe did not start the checkout. Nothing was charged.",
  "card-paid": "Stripe confirmed the card payment.",
  "card-pending": "Stripe has not confirmed that payment yet.",
  "card-cancelled": "The card checkout was closed before payment.",
  "nothing-due": "This job has nothing due.",
  "too-small": "Stripe cannot charge less than $0.50. Record this balance as cash or check.",
  "too-large": "A single card checkout is limited to $100,000. Record the payment in parts.",
  invalid: "Check the form and try again.",
  "contact-sent": "Message received. Rob will follow up.",
  "too-many": "Too many messages just now. Try again in a little while.",
  "photo-type": "Use a JPEG, PNG, or WebP image.",
  "photo-size": "That image is too large. Keep it under 1.5 MB.",
  samples: "Sample jobs removed.",
  origin: "This browser did not share a return address, so checkout did not start.",
};

export function noticeText(code: string | undefined): string | null {
  if (!code) return null;
  return NOTICES[code] ?? null;
}
