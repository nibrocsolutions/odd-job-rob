import Link from "next/link";
import { SampleTag } from "@/components/bits";
import { listCustomers } from "@/lib/jobs";

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const customers = await listCustomers(q ?? "");
  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">Customers</p>
          <h1>People</h1>
        </div>
        <Link className="button" href="/office/customers/new">
          Add
        </Link>
      </div>
      <form className="filters" method="get">
        <input name="q" defaultValue={q ?? ""} placeholder="Search" aria-label="Search customers" />
        <button className="button button-quiet" type="submit">
          Search
        </button>
      </form>
      {customers.length === 0 ? <p>No customers yet.</p> : null}
      <ul className="list">
        {customers.map((customer) => (
          <li key={customer.id}>
            <Link className="item" href={`/office/customers/${customer.id}`}>
              <strong>{customer.name}</strong> <SampleTag sample={customer.isSample} />
              <p className="meta">
                {customer.phone} {customer.email}
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
