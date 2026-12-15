import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Money, Notice, StatusPill } from "@/components/bits";
import { formatMoney, formatQty } from "@/lib/format";
import { publicBill } from "@/lib/jobs";
import { stripeStatus } from "@/lib/stripe";

export const metadata: Metadata = { title: "Pay", robots: { index: false, follow: false } };

export default async function PayPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  const { token } = await params;
  const { notice } = await searchParams;
  const bill = await publicBill(token);
  if (!bill) notFound();
  const stripe = await stripeStatus();
  return (
    <main className="receipt" id="content">
      <p className="eyebrow">{bill.businessName}</p>
      <h1>{bill.expired ? "This link has expired" : "Payment"}</h1>
      {bill.expired ? (
        <p>Ask Rob for a new link.</p>
      ) : (
        <>
          <p className="meta">
            {bill.invoiceNumber ?? bill.number} · {bill.customerName}
          </p>
          <h2>{bill.title}</h2>
          {bill.customerNote ? <p>{bill.customerNote}</p> : null}
          {bill.isSample ? <p className="notice">Sample bill. This is not a real charge.</p> : null}
          <Notice code={notice} />
          <ul className="lines">
            {bill.lines.map((line, index) => (
              <li className="line-row" key={`${line.description}-${index}`}>
                <div>
                  <strong>{line.description}</strong>
                  <p className="meta">Qty {formatQty(line.quantity)}</p>
                </div>
                <span>{formatMoney(line.amountCents)}</span>
              </li>
            ))}
          </ul>
          <p className="meta">
            Total <Money cents={bill.totalCents} /> · Paid <Money cents={bill.paidCents} />
          </p>
          <p className="big-due">
            <Money cents={bill.dueCents} />
          </p>
          <StatusPill status={bill.status} />
          {bill.dueCents <= 0 ? (
            <p className="callout">Paid. Thank you.</p>
          ) : stripe.ok ? (
            <form method="post" action={`/api/pay/${token}/checkout`}>
              <button className="button" type="submit">
                Pay {formatMoney(bill.dueCents)}
              </button>
              {stripe.testMode ? (
                <p className="fine">This checkout is in Stripe test mode and will not collect real money.</p>
              ) : (
                <p className="fine">Cards, Apple Pay, and Google Pay open on Stripe’s page.</p>
              )}
            </form>
          ) : (
            <p className="callout">Card payment is not turned on yet. Ask Rob about cash or check.</p>
          )}
        </>
      )}
      <p className="fine">
        Odd Job Rob is a <a href="https://nibrocsolutions.com">nibrocsolutions</a> company.
      </p>
    </main>
  );
}
