import { CATEGORIES, CATEGORY_LABELS, PRIORITIES, PRIORITY_LABELS, STATUSES, STATUS_LABELS } from "@/lib/labels";
import { listCustomers } from "@/lib/jobs";

export default async function NewJobPage({
  searchParams,
}: {
  searchParams: Promise<{ customer?: string }>;
}) {
  const { customer } = await searchParams;
  const customers = await listCustomers();
  return (
    <>
      <p className="eyebrow">New job</p>
      <h1>Open a job</h1>
      <form className="form-card" method="post" action="/api/office/jobs">
        <label className="field">
          <span>Existing customer</span>
          <select name="customer_id" defaultValue={customer ?? ""}>
            <option value="">New customer</option>
            {customers.map((customer) => (
              <option key={customer.id} value={customer.id}>
                {customer.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>New customer name</span>
          <input name="customer_name" maxLength={120} />
        </label>
        <div className="split">
          <label className="field">
            <span>Phone</span>
            <input name="phone" maxLength={40} />
          </label>
          <label className="field">
            <span>Email</span>
            <input name="email" maxLength={254} />
          </label>
        </div>
        <label className="field">
          <span>Job title</span>
          <input name="title" required maxLength={140} />
        </label>
        <div className="split">
          <label className="field">
            <span>Kind</span>
            <select name="category" required defaultValue="other">
              {CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {CATEGORY_LABELS[category]}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Priority</span>
            <select name="priority" defaultValue="normal">
              {PRIORITIES.map((priority) => (
                <option key={priority} value={priority}>
                  {PRIORITY_LABELS[priority]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="field">
          <span>Status</span>
          <select name="status" defaultValue="scheduled">
            {STATUSES.map((status) => (
              <option key={status} value={status}>
                {STATUS_LABELS[status]}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Scheduled</span>
          <input name="scheduled_start" type="datetime-local" />
        </label>
        <label className="field">
          <span>Service address</span>
          <input name="service_address" maxLength={300} />
        </label>
        <label className="field">
          <span>Work summary, shown on the bill</span>
          <textarea name="description" maxLength={4000} />
        </label>
        <label className="field">
          <span>Note on the bill</span>
          <input name="customer_note" maxLength={1000} />
        </label>
        <button className="button" type="submit">
          Save job
        </button>
      </form>
    </>
  );
}
