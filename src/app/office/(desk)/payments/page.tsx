import Link from "next/link";
import { MethodLabel, Money, StatusPill } from "@/components/bits";
import { formatWhen } from "@/lib/format";
import { recentPayments } from "@/lib/jobs";

export default async function PaymentsPage() {
  const payments = await recentPayments();
  return (
    <>
      <p className="eyebrow">Payments</p>
      <h1>Ledger</h1>
      {payments.length === 0 ? <p>No payments yet.</p> : null}
      <ul className="list">
        {payments.map((payment) => (
          <li key={payment.id}>
            <Link className="item" href={`/office/jobs/${payment.jobId}`}>
              <div className="item-top">
                <strong>
                  {payment.jobNumber} · {payment.title}
                </strong>
                <Money cents={payment.amountCents} />
              </div>
              <p className="meta">
                <MethodLabel method={payment.method} /> · <StatusPill status={payment.status} /> ·{" "}
                {formatWhen(payment.receivedAt)}
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
