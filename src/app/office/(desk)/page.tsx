import Link from "next/link";
import { CategoryPill, Money, Notice, SampleTag, StatusPill } from "@/components/bits";
import { formatDay, formatWhen } from "@/lib/format";
import { todayBoard, type JobSummary } from "@/lib/jobs";
import { stripeStatus } from "@/lib/stripe";

export default async function TodayPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  const { notice } = await searchParams;
  const board = await todayBoard();
  const stripe = await stripeStatus();
  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">Today</p>
          <h1>{formatDay(new Date())}</h1>
        </div>
        <Link className="button" href="/office/jobs/new">
          New job
        </Link>
      </div>
      <Notice code={notice} />
      <p className={stripe.ok ? "callout" : "callout callout-warn"}>
        {stripe.ok
          ? stripe.testMode
            ? "Card payments are in Stripe test mode. A test card does not collect real money."
            : "Card payments are live. Apple Pay and cards open on Stripe’s page."
          : "Card payments are off until Stripe is connected. Cash, check, and pay links still work."}
      </p>
      <section className="section">
        <h2>On the schedule</h2>
        <JobList jobs={board.scheduled} empty="Nothing scheduled today." />
      </section>
      <section className="section">
        <h2>Still due</h2>
        <JobList jobs={board.due} empty="No open balances." showDue />
      </section>
      <section className="section">
        <h2>Open jobs</h2>
        <JobList jobs={board.open} empty="No open jobs." />
      </section>
      <form method="post" action="/api/office/sample">
        <button className="button button-quiet" type="submit">
          Remove sample jobs
        </button>
      </form>
    </>
  );
}

function JobList({ jobs, empty, showDue = false }: { jobs: JobSummary[]; empty: string; showDue?: boolean }) {
  if (!jobs.length) return <p className="fine">{empty}</p>;
  return (
    <ul className="list">
      {jobs.map((job) => (
        <li key={job.id}>
          <Link className="item" href={`/office/jobs/${job.id}`}>
            <div className="item-top">
              <strong>{job.title}</strong>
              <Money cents={showDue ? Math.max(0, job.totalCents - job.paidCents) : job.totalCents} />
            </div>
            <p className="meta">
              {job.customerName} · {formatWhen(job.scheduledStart)}
            </p>
            <p className="meta">
              <StatusPill status={job.status} /> <CategoryPill category={job.category} /> <SampleTag sample={job.isSample} />
            </p>
          </Link>
        </li>
      ))}
    </ul>
  );
}
