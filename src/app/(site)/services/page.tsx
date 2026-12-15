import type { Metadata } from "next";
import Link from "next/link";
import { offerings } from "@/lib/services";

export const metadata: Metadata = { title: "Services" };

export default function ServicesPage() {
  return (
    <div className="wrap">
      <p className="eyebrow">Services</p>
      <h1>The work, in plain terms.</h1>
      <p className="lede">
        One person, a short list. If a job needs a crew or a license Rob does not hold, he will say so before anyone
        is on the clock.
      </p>
      {offerings.map((item) => (
        <section className="service-block" id={item.slug} key={item.slug}>
          <h2>{item.title}</h2>
          <p>{item.detail}</p>
          <ul className="examples">
            {item.examples.map((example) => (
              <li key={example}>{example}</li>
            ))}
          </ul>
        </section>
      ))}
      <p>
        <Link className="button" href="/contact">
          Request a job
        </Link>
      </p>
    </div>
  );
}
