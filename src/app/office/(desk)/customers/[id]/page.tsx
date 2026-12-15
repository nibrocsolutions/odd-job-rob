import Link from "next/link";
import { notFound } from "next/navigation";
import { Money, Notice, SampleTag, StatusPill } from "@/components/bits";
import { getCustomer, jobsForCustomer } from "@/lib/jobs";

export default async function CustomerPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  const { id } = await params;
  const { notice } = await searchParams;
  const customer = await getCustomer(id);
  if (!customer) notFound();
  const jobs = await jobsForCustomer(customer.id);
  const action = `/api/office/customers/${customer.id}`;
  return (
    <>
      <p className="meta">
        <Link href="/office/customers">Customers</Link>
      </p>
      <h1>
        {customer.name} <SampleTag sample={customer.isSample} />
      </h1>
      <Notice code={notice} />
      <p>
        <Link className="button" href={`/office/jobs/new?customer=${customer.id}`}>
          New job
        </Link>
      </p>
      <ul className="list">
        {jobs.map((job) => (
          <li key={job.id}>
            <Link className="item" href={`/office/jobs/${job.id}`}>
              <div className="item-top">
                <strong>{job.title}</strong>
                <Money cents={job.totalCents} />
              </div>
              <StatusPill status={job.status} />
            </Link>
          </li>
        ))}
      </ul>
      <form className="form-card" method="post" action={action}>
        <input type="hidden" name="intent" value="save" />
        <label className="field">
          <span>Name</span>
          <input name="name" required maxLength={120} defaultValue={customer.name} />
        </label>
        <div className="split">
          <label className="field">
            <span>Phone</span>
            <input name="phone" maxLength={40} defaultValue={customer.phone} />
          </label>
          <label className="field">
            <span>Email</span>
            <input name="email" maxLength={254} defaultValue={customer.email} />
          </label>
        </div>
        <label className="field">
          <span>Street</span>
          <input name="address_line" maxLength={160} defaultValue={customer.addressLine} />
        </label>
        <div className="split">
          <label className="field">
            <span>City</span>
            <input name="city" maxLength={80} defaultValue={customer.city} />
          </label>
          <label className="field">
            <span>State</span>
            <input name="region" maxLength={40} defaultValue={customer.region} />
          </label>
        </div>
        <label className="field">
          <span>Postal code</span>
          <input name="postal_code" maxLength={20} defaultValue={customer.postalCode} />
        </label>
        <label className="field">
          <span>Notes</span>
          <textarea name="notes" maxLength={2000} defaultValue={customer.notes} />
        </label>
        <button className="button" type="submit">
          Save
        </button>
      </form>
      <form method="post" action={action}>
        <input type="hidden" name="intent" value="delete" />
        <label className="check">
          <input type="checkbox" name="confirm" value="yes" required />
          <span>Delete this customer and their jobs</span>
        </label>
        <button className="button button-danger" type="submit">
          Delete customer
        </button>
      </form>
    </>
  );
}
