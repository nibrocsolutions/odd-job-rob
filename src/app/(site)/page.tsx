import Link from "next/link";
import { offerings } from "@/lib/services";

export default function HomePage() {
  return (
    <div className="wrap">
      <section className="hero">
        <p className="eyebrow">
          <a href="https://nibrocsolutions.com">A nibrocsolutions company</a>
        </p>
        <h1>Small jobs, done carefully.</h1>
        <p className="lede">
          Websites and small software. Light HVAC. A fixture that needs replacing, a home Wi-Fi check, pictures on
          the wall. Odd Job Rob takes the work that is real, limited, and worth doing well.
        </p>
        <div className="hero-actions">
          <Link className="button" href="/contact">
            Request a job
          </Link>
          <Link className="button button-secondary" href="/services">
            See the work
          </Link>
        </div>
      </section>

      <section className="section" aria-labelledby="work">
        <h2 id="work">What the shop takes on</h2>
        <div className="grid-services">
          {offerings.map((item) => (
            <article className="card" key={item.slug}>
              <h3>
                <Link href={`/services#${item.slug}`}>{item.title}</Link>
              </h3>
              <p>{item.summary}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="section" aria-labelledby="how">
        <h2 id="how">How a job goes</h2>
        <div className="steps">
          <article>
            <p className="step-no">01</p>
            <h3>You describe it</h3>
            <p>A sentence or two is enough. Rob will say if it fits.</p>
          </article>
          <article>
            <p className="step-no">02</p>
            <h3>The work stays scoped</h3>
            <p>Time and materials are written on the job, so the bill matches what was done.</p>
          </article>
          <article>
            <p className="step-no">03</p>
            <h3>You pay when it is done</h3>
            <p>Card on his phone, a link by email, cash, or check.</p>
          </article>
        </div>
      </section>
    </div>
  );
}
