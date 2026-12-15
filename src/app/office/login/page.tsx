import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Notice } from "@/components/bits";
import { officeOpen, passwordConfigured, publishedApp, requestFromHeaders } from "@/lib/auth";

export const metadata: Metadata = { title: "Office", robots: { index: false, follow: false } };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  const gate = await officeOpen(await requestFromHeaders());
  if (gate.ok) redirect("/office");
  const { notice } = await searchParams;
  return (
    <main className="login-shell" id="content">
      <div className="login-card">
        <p className="eyebrow">
          <Link href="/">Odd Job Rob</Link>
        </p>
        <h1>Office</h1>
        <p>Jobs, customers, and payments. This is the page to open from the field.</p>
        <Notice code={notice} />
        {publishedApp() && !passwordConfigured() ? (
          <p className="callout callout-warn">
            Add ADMIN_PASSWORD in App Secrets to unlock the office. Customers can still open the public site and pay
            links.
          </p>
        ) : null}
        <form className="form-card" method="post" action="/api/auth/login">
          <label className="field">
            <span>Password</span>
            <input name="password" type="password" autoComplete="current-password" required />
          </label>
          <button className="button" type="submit">
            Unlock
          </button>
        </form>
        <p className="fine">
          Odd Job Rob is a <a href="https://nibrocsolutions.com">nibrocsolutions</a> company.
        </p>
      </div>
    </main>
  );
}
