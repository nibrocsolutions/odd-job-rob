import type { Metadata } from "next";
import { Notice } from "@/components/bits";
import { mailHref, telHref } from "@/lib/format";
import { CATEGORIES, CATEGORY_LABELS } from "@/lib/labels";
import { getShop } from "@/lib/shop";

export const metadata: Metadata = { title: "Contact" };

export default async function ContactPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  const { notice } = await searchParams;
  const shop = await getShop();
  const phone = telHref(shop.phone);
  const email = mailHref(shop.email);
  return (
    <div className="narrow">
      <p className="eyebrow">Contact</p>
      <h1>Tell Rob what you need.</h1>
      <p className="lede">A short note is enough. This goes on his job list. It is not posted on the site.</p>
      {shop.serviceArea ? <p>Working around {shop.serviceArea}.</p> : null}
      {phone || email ? (
        <p>
          {phone ? <a href={phone}>{shop.phone}</a> : null}
          {phone && email ? " · " : null}
          {email ? <a href={email}>{shop.email}</a> : null}
        </p>
      ) : null}
      <Notice code={notice} />
      <form className="form-card" method="post" action="/api/contact">
        <div className="hp" aria-hidden="true">
          <label>
            Company website
            <input name="company_website" tabIndex={-1} autoComplete="off" />
          </label>
        </div>
        <label className="field">
          <span>Name</span>
          <input name="name" required maxLength={120} autoComplete="name" />
        </label>
        <div className="split">
          <label className="field">
            <span>Phone</span>
            <input name="phone" maxLength={40} autoComplete="tel" inputMode="tel" />
          </label>
          <label className="field">
            <span>Email</span>
            <input name="email" maxLength={254} autoComplete="email" inputMode="email" />
          </label>
        </div>
        <label className="field">
          <span>What kind of job</span>
          <select name="category" required defaultValue="">
            <option value="" disabled>
              Choose one
            </option>
            {CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {CATEGORY_LABELS[category]}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Where</span>
          <input name="address" maxLength={300} autoComplete="street-address" />
        </label>
        <label className="field">
          <span>What you need</span>
          <textarea name="message" required maxLength={2000} />
        </label>
        <button className="button" type="submit">
          Send
        </button>
        <p className="fine">Include a phone number or an email so Rob can reply.</p>
      </form>
    </div>
  );
}
