import { Notice } from "@/components/bits";
import type { SecretSource } from "@/lib/secrets";
import { connectionStatus } from "@/lib/settings";

export const metadata = { title: "Admin" };

function savedLine(source: SecretSource, label: string, tail: string): string {
  const ending = tail ? ` Ending in ${tail}.` : "";
  if (source === "saved") return `${label} is saved in the app.${ending}`;
  if (source === "environment") {
    return `${label} is coming from the server.${ending} Saving a value here replaces it until you remove the saved one.`;
  }
  return `${label} is not set.`;
}

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  const { notice } = await searchParams;
  const status = await connectionStatus();
  const stripeLabel =
    status.stripeMode === "test" ? "Stripe test key" : status.stripeMode === "live" ? "Stripe live key" : "Stripe secret key";
  return (
    <>
      <p className="eyebrow">Admin</p>
      <h1>Connections</h1>
      <p>
        The office password, Stripe, and server email are saved here. The next payment or email uses the new value.
        Nothing on this page needs a restart, and a key is not shown again after you save it.
      </p>
      <Notice code={notice} />
      <form className="stack" method="post" action="/api/office/admin">
        <section className="form-card">
          <h2>Office password</h2>
          <p className="fine">{savedLine(status.password, "Password", "")}</p>
          <label className="field">
            <span>New password, at least 8 characters</span>
            <input name="password" type="password" autoComplete="new-password" maxLength={200} />
          </label>
          <label className="field">
            <span>Type the new password again</span>
            <input name="confirm" type="password" autoComplete="new-password" maxLength={200} />
          </label>
          {status.password === "saved" ? (
            <label className="check">
              <input type="checkbox" name="clear_password" value="yes" />
              <span>Remove the saved password and use the server password, if one is set</span>
            </label>
          ) : null}
        </section>
        <section className="form-card">
          <h2>Stripe</h2>
          <p className="fine">{savedLine(status.stripe, stripeLabel, status.stripeTail)}</p>
          <label className="field">
            <span>Secret key, sk_ or rk_</span>
            <input name="stripe_secret_key" type="password" autoComplete="off" maxLength={200} spellCheck={false} />
          </label>
          {status.stripe === "saved" ? (
            <label className="check">
              <input type="checkbox" name="clear_stripe" value="yes" />
              <span>Remove the saved Stripe key</span>
            </label>
          ) : null}
          <p className="fine">{savedLine(status.webhook, "Webhook signing secret", status.webhookTail)}</p>
          <label className="field">
            <span>Webhook signing secret, whsec_</span>
            <input name="stripe_webhook_secret" type="password" autoComplete="off" maxLength={200} spellCheck={false} />
          </label>
          {status.webhook === "saved" ? (
            <label className="check">
              <input type="checkbox" name="clear_webhook" value="yes" />
              <span>Remove the saved webhook secret</span>
            </label>
          ) : null}
          <p className="fine">
            In Stripe, add a webhook for this site’s /api/stripe/webhook. Listen for checkout.session.completed,
            checkout.session.async_payment_succeeded, checkout.session.expired, and
            checkout.session.async_payment_failed. Apple Pay shows on Stripe’s page when the account has it turned on.
          </p>
          {status.stripeMode === "test" ? (
            <p className="fine">Test mode does not collect real money. The test card is 4242 4242 4242 4242.</p>
          ) : null}
        </section>
        <section className="form-card">
          <h2>Server email</h2>
          <p className="fine">
            Open in Mail on the phone does not need this. Use it only when the server should send the pay link.
          </p>
          <p className="fine">{savedLine(status.resendKey, "Resend key", status.resendTail)}</p>
          <label className="field">
            <span>Resend API key, re_</span>
            <input name="resend_api_key" type="password" autoComplete="off" maxLength={200} spellCheck={false} />
          </label>
          {status.resendKey === "saved" ? (
            <label className="check">
              <input type="checkbox" name="clear_resend" value="yes" />
              <span>Remove the saved Resend key</span>
            </label>
          ) : null}
          <p className="fine">{savedLine(status.resendFrom, "From address", "")}</p>
          <label className="field">
            <span>From address Resend has verified</span>
            <input
              name="resend_from"
              type="email"
              autoComplete="off"
              maxLength={200}
              defaultValue={status.fromAddress}
            />
          </label>
        </section>
        <button className="button" type="submit">
          Save connections
        </button>
      </form>
    </>
  );
}
