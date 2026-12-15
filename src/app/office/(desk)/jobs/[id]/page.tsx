import Link from "next/link";
import { notFound } from "next/navigation";
import { CategoryPill, MethodLabel, Money, Notice, SampleTag, StatusPill } from "@/components/bits";
import { dateToZonedInput, formatMoney, formatQty, formatWhen } from "@/lib/format";
import { centsToInput } from "@/lib/money";
import { getJob } from "@/lib/jobs";
import {
  CATEGORIES,
  CATEGORY_LABELS,
  KIND_LABELS,
  LINE_KINDS,
  PRIORITIES,
  PRIORITY_LABELS,
  STATUSES,
  STATUS_LABELS,
} from "@/lib/labels";

export default async function JobPage({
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
  const action = `/api/office/jobs/${job.id}`;
  return (
    <>
      <p className="meta">
        <Link href="/office/jobs">Jobs</Link> · {job.number}
        {job.invoiceNumber ? ` · ${job.invoiceNumber}` : ""}
      </p>
      <div className="page-head">
        <div>
          <h1>{job.title}</h1>
          <p className="meta">
            <Link href={`/office/customers/${job.customerId}`}>{job.customerName}</Link>
            {" · "}
            {formatWhen(job.scheduledStart)}
          </p>
          <p className="meta">
            <StatusPill status={job.status} /> <CategoryPill category={job.category} />{" "}
            <SampleTag sample={job.isSample} />
          </p>
        </div>
      </div>
      <Notice code={notice} />
      <p className="due">
        Due <Money cents={job.dueCents} />
      </p>
      <p className="meta">
        Total <Money cents={job.totalCents} /> · Paid <Money cents={job.paidCents} />
      </p>
      <p>
        <Link className="button" href={`/office/jobs/${job.id}/pay`}>
          Take payment
        </Link>
      </p>
      {job.description ? <p>{job.description}</p> : null}
      {job.serviceAddress ? <p className="meta">{job.serviceAddress}</p> : null}
      {job.customerNote ? <p className="callout">On the bill: {job.customerNote}</p> : null}

      <h2>Lines</h2>
      {job.lines.length === 0 ? <p className="fine">No time or materials yet.</p> : null}
      <ul className="lines">
        {job.lines.map((line) => (
          <li className="line-row" key={line.id}>
            <div>
              <strong>{line.description}</strong>
              <p className="meta">
                {KIND_LABELS[line.kind] ?? line.kind} · {formatQty(line.quantity)} × {formatMoney(line.unitPriceCents)}
              </p>
            </div>
            <form method="post" action={action}>
              <input type="hidden" name="intent" value="delete-line" />
              <input type="hidden" name="line_id" value={line.id} />
              <button className="button button-quiet" type="submit">
                Remove
              </button>
            </form>
          </li>
        ))}
      </ul>
      <form className="form-card" method="post" action={action}>
        <input type="hidden" name="intent" value="add-line" />
        <label className="field">
          <span>Description</span>
          <input name="description" required maxLength={200} />
        </label>
        <div className="split">
          <label className="field">
            <span>Kind</span>
            <select name="kind" defaultValue="labor">
              {LINE_KINDS.map((kind) => (
                <option key={kind} value={kind}>
                  {KIND_LABELS[kind]}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Quantity</span>
            <input name="quantity" required inputMode="decimal" defaultValue="1" />
          </label>
        </div>
        <label className="field">
          <span>Unit price</span>
          <input name="unit_price" required inputMode="decimal" placeholder="0.00" />
        </label>
        <button className="button button-secondary" type="submit">
          Add line
        </button>
      </form>

      <h2>Payments</h2>
      {job.payments.length === 0 ? <p className="fine">Nothing recorded yet.</p> : null}
      {job.payments.map((payment) => (
        <div className="pay-row" key={payment.id}>
          <div>
            <strong>
              <MethodLabel method={payment.method} /> · <Money cents={payment.amountCents} />
            </strong>
            <p className="meta">
              <StatusPill status={payment.status} /> {payment.note}
            </p>
          </div>
          {payment.status === "succeeded" ? (
            <form method="post" action={action}>
              <input type="hidden" name="intent" value="refund" />
              <input type="hidden" name="payment_id" value={payment.id} />
              <button className="button button-quiet" type="submit">
                Refund
              </button>
            </form>
          ) : null}
        </div>
      ))}

      <h2>Internal notes</h2>
      <ul className="history">
        {job.notes.map((note) => (
          <li key={note.id}>
            <p>{note.body}</p>
            <p className="fine">{formatWhen(note.createdAt)}</p>
          </li>
        ))}
      </ul>
      <form method="post" action={action}>
        <input type="hidden" name="intent" value="note" />
        <label className="field">
          <span>Note, not shown to the customer</span>
          <textarea name="body" maxLength={2000} />
        </label>
        <button className="button button-quiet" type="submit">
          Save note
        </button>
      </form>

      <details className="editor">
        <summary>Edit job</summary>
        <form className="form-card" method="post" action={action}>
          <input type="hidden" name="intent" value="details" />
          <label className="field">
            <span>Title</span>
            <input name="title" required maxLength={140} defaultValue={job.title} />
          </label>
          <div className="split">
            <label className="field">
              <span>Kind</span>
              <select name="category" defaultValue={job.category}>
                {CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {CATEGORY_LABELS[category]}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Priority</span>
              <select name="priority" defaultValue={job.priority}>
                {PRIORITIES.map((priority) => (
                  <option key={priority} value={priority}>
                    {PRIORITY_LABELS[priority]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="field">
            <span>Scheduled</span>
            <input name="scheduled_start" type="datetime-local" defaultValue={dateToZonedInput(job.scheduledStart)} />
          </label>
          <label className="field">
            <span>Service address</span>
            <input name="service_address" maxLength={300} defaultValue={job.serviceAddress} />
          </label>
          <label className="field">
            <span>Work summary</span>
            <textarea name="description" maxLength={4000} defaultValue={job.description} />
          </label>
          <label className="field">
            <span>Note on the bill</span>
            <input name="customer_note" maxLength={1000} defaultValue={job.customerNote} />
          </label>
          <label className="field">
            <span>Discount</span>
            <input name="discount" inputMode="decimal" defaultValue={centsToInput(job.discountCents)} />
          </label>
          <label className="field">
            <span>Tax percent</span>
            <input name="tax_percent" inputMode="decimal" defaultValue={(job.taxRateBps / 100).toFixed(2)} />
          </label>
          <label className="check">
            <input type="checkbox" name="tax_labor" defaultChecked={job.taxLabor} />
            <span>Tax time</span>
          </label>
          <button className="button" type="submit">
            Save changes
          </button>
        </form>
        <form method="post" action={action}>
          <input type="hidden" name="intent" value="status" />
          <label className="field">
            <span>Status</span>
            <select name="status" defaultValue={job.status}>
              {STATUSES.map((status) => (
                <option key={status} value={status}>
                  {STATUS_LABELS[status]}
                </option>
              ))}
            </select>
          </label>
          <button className="button button-secondary" type="submit">
            Update status
          </button>
        </form>
        <form method="post" action={action}>
          <input type="hidden" name="intent" value="delete" />
          <label className="check">
            <input type="checkbox" name="confirm" value="yes" required />
            <span>Delete this job</span>
          </label>
          <button className="button button-danger" type="submit">
            Delete job
          </button>
        </form>
      </details>

      <h2>History</h2>
      <ul className="history">
        {job.events.map((event) => (
          <li key={event.id}>
            <p>{event.message}</p>
            <p className="fine">{formatWhen(event.createdAt)}</p>
          </li>
        ))}
      </ul>
    </>
  );
}
