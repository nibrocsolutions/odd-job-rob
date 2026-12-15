import Link from "next/link";
import { notFound } from "next/navigation";
import { Money, Notice } from "@/components/bits";
import { PayLinkTools } from "@/components/pay-link-tools";
import { centsToInput } from "@/lib/money";
import { currentPayLink, getJob } from "@/lib/jobs";
import { mailReady, stripeStatus } from "@/lib/stripe";

export default async function TakePaymentPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  const { id } = await params;
  const { notice } = await searchParams;
  const job = await getJob(id);
  if (!job) notFound();
  const stripe = await stripeStatus();
  const emailReady = await mailReady();
  const link = await currentPayLink(job.id);
  const action = `/api/office/jobs/${job.id}`;
  return (
    <>
      <p className="meta">
        <Link href={`/office/jobs/${job.id}`}>{job.number}</Link>
      </p>
      <h1>Take payment</h1>
      <p className="meta">{job.customerName}</p>
      <p>{job.title}</p>
      <p className="big-due">
        <Money cents={job.dueCents} />
      </p>
      <Notice code={notice} />
      {job.dueCents <= 0 ? <p className="callout">Nothing is due on this job.</p> : null}
      <div className="stack">
        {stripe.ok ? (
          <form method="post" action={`/api/office/jobs/${job.id}/checkout`}>
            <button className="button" type="submit">
              Take a card on this phone
            </button>
          </form>
        ) : (
          <p className="callout callout-warn">
            Card checkout is off until Stripe is saved on Admin. Cash, check, and a pay link still work. Apple Pay
            and cards run on Stripe’s page once the keys are in.
          </p>
        )}
        {stripe.ok && stripe.testMode ? (
          <p className="fine">Stripe is in test mode. Use card 4242 4242 4242 4242. It will not collect real money.</p>
        ) : null}
      </div>
      <section className="section">
        <h2>Email a pay link</h2>
        <p className="fine">
          The customer opens the link and pays by card. On this phone, Open in Mail uses the Mail app.
        </p>
        {link ? (
          <>
            <PayLinkTools path={`/pay/${link}`} email={job.customerEmail} jobLabel={`${job.number} ${job.title}`} />
            {emailReady ? (
              <form className="form-card" method="post" action={action}>
                <input type="hidden" name="intent" value="email" />
                <label className="field">
                  <span>Email address</span>
                  <input name="email" type="email" required defaultValue={job.customerEmail} maxLength={254} />
                </label>
                <button className="button button-secondary" type="submit">
                  Send from the server
                </button>
              </form>
            ) : (
              <p className="fine">Server email is off. Open in Mail does not need it.</p>
            )}
          </>
        ) : (
          <form method="post" action={action}>
            <input type="hidden" name="intent" value="pay-link" />
            <button className="button button-secondary" type="submit">
              Create a pay link
            </button>
          </form>
        )}
      </section>
      <section className="section">
        <h2>Cash or check</h2>
        <form className="form-card" method="post" action={action}>
          <input type="hidden" name="intent" value="manual-payment" />
          <label className="field">
            <span>Amount</span>
            <input name="amount" inputMode="decimal" required defaultValue={centsToInput(job.dueCents)} />
          </label>
          <label className="field">
            <span>Method</span>
            <select name="method" defaultValue="cash">
              <option value="cash">Cash</option>
              <option value="check">Check</option>
              <option value="other">Other</option>
            </select>
          </label>
          <label className="field">
            <span>Note</span>
            <input name="note" maxLength={200} />
          </label>
          <button className="button" type="submit">
            Record payment
          </button>
        </form>
      </section>
    </>
  );
}
