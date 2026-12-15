import Link from "next/link";
import { CategoryPill, Money, SampleTag, StatusPill } from "@/components/bits";
import { formatWhen } from "@/lib/format";
import { CATEGORIES, CATEGORY_LABELS, STATUSES, STATUS_LABELS } from "@/lib/labels";
import { listJobs } from "@/lib/jobs";

export default async function JobsPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; status?: string; q?: string }>;
}) {
  const query = await searchParams;
  const jobs = await listJobs({ category: query.category, status: query.status, q: query.q });
  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">Jobs</p>
          <h1>Job book</h1>
        </div>
        <Link className="button" href="/office/jobs/new">
          New job
        </Link>
      </div>
      <form className="filters" method="get">
        <select name="category" defaultValue={query.category ?? ""} aria-label="Kind of job">
          <option value="">All kinds</option>
          {CATEGORIES.map((category) => (
            <option key={category} value={category}>
              {CATEGORY_LABELS[category]}
            </option>
          ))}
        </select>
        <select name="status" defaultValue={query.status ?? ""} aria-label="Status">
          <option value="">Any status</option>
          {STATUSES.map((status) => (
            <option key={status} value={status}>
              {STATUS_LABELS[status]}
            </option>
          ))}
        </select>
        <input name="q" defaultValue={query.q ?? ""} placeholder="Search" aria-label="Search jobs" />
        <button className="button button-quiet" type="submit">
          Filter
        </button>
      </form>
      {jobs.length === 0 ? (
        <p>No jobs match.</p>
      ) : (
        <ul className="list">
          {jobs.map((job) => (
            <li key={job.id}>
              <Link className="item" href={`/office/jobs/${job.id}`}>
                <div className="item-top">
                  <strong>
                    {job.number} · {job.title}
                  </strong>
                  <Money cents={job.totalCents} />
                </div>
                <p className="meta">
                  {job.customerName} · {formatWhen(job.scheduledStart)}
                </p>
                <p className="meta">
                  <StatusPill status={job.status} /> <CategoryPill category={job.category} />{" "}
                  <SampleTag sample={job.isSample} />
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
