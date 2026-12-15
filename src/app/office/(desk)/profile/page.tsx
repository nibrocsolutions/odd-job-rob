import { Notice } from "@/components/bits";
import { getShop } from "@/lib/shop";
import { mailReady, stripeStatus } from "@/lib/stripe";

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  const { notice } = await searchParams;
  const shop = await getShop();
  const stripe = stripeStatus();
  const version = shop.updatedAt ? `?v=${encodeURIComponent(shop.updatedAt)}` : "";
  return (
    <>
      <p className="eyebrow">Profile</p>
      <h1>Shop profile</h1>
      <p>The portrait is used on the About page and here. Phone and email show on Contact once you save them.</p>
      <Notice code={notice} />
      <img className="profile-photo" src={`/portrait${version}`} alt="Current portrait of Rob Corbin" />
      <form className="form-card" method="post" action="/api/office/profile/photo" encType="multipart/form-data">
        <label className="field">
          <span>Replace portrait</span>
          <input name="photo" type="file" accept="image/jpeg,image/png,image/webp" required />
        </label>
        <button className="button" type="submit">
          Upload
        </button>
      </form>
      <form method="post" action="/api/office/profile/photo">
        <input type="hidden" name="intent" value="clear" />
        <button className="button button-quiet" type="submit">
          Use the original portrait
        </button>
      </form>
      <form className="form-card" method="post" action="/api/office/profile">
        <label className="field">
          <span>Business name</span>
          <input name="business_name" required maxLength={120} defaultValue={shop.businessName} />
        </label>
        <div className="split">
          <label className="field">
            <span>Phone</span>
            <input name="phone" maxLength={40} defaultValue={shop.phone} />
          </label>
          <label className="field">
            <span>Email</span>
            <input name="email" maxLength={254} defaultValue={shop.email} />
          </label>
        </div>
        <label className="field">
          <span>Address</span>
          <input name="address" maxLength={300} defaultValue={shop.address} />
        </label>
        <label className="field">
          <span>Service area, shown on Contact</span>
          <input name="service_area" maxLength={160} defaultValue={shop.serviceArea} />
        </label>
        <label className="field">
          <span>Sales tax percent, copied onto new jobs</span>
          <input name="tax_percent" inputMode="decimal" defaultValue={(shop.taxRateBps / 100).toFixed(2)} />
        </label>
        <label className="check">
          <input type="checkbox" name="tax_labor" defaultChecked={shop.taxLabor} />
          <span>Tax time on new jobs</span>
        </label>
        <button className="button" type="submit">
          Save profile
        </button>
      </form>
      <details className="editor">
        <summary>Payments setup</summary>
        <p>
          Cards: {stripe.ok ? (stripe.testMode ? "Stripe test mode" : "Stripe live") : "not connected"}. Server email:{" "}
          {mailReady() ? "connected" : "not connected"}.
        </p>
        <p>
          Cash, check, and the Mail app work without extra accounts. To take cards, add STRIPE_SECRET_KEY and
          STRIPE_WEBHOOK_SECRET in App Secrets. Point a Stripe webhook at /api/stripe/webhook for
          checkout.session.completed, checkout.session.async_payment_succeeded, checkout.session.expired, and
          checkout.session.async_payment_failed.
        </p>
        <p>
          Apple Pay and Google Pay show on Stripe’s checkout page when they are turned on in the Stripe account. Hand
          the phone over, or email the pay link.
        </p>
        <p>
          To send the pay link from this server, add RESEND_API_KEY and RESEND_FROM. RESEND_FROM has to be a sender
          Resend has verified. The office password is ADMIN_PASSWORD.
        </p>
      </details>
    </>
  );
}
