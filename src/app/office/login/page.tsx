import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Notice } from "@/components/bits";
import { officeOpen, passwordConfigured, requestFromHeaders } from "@/lib/auth";

export const metadata: Metadata = { title: "Office", robots: { index: false, follow: false } };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  const gate = await officeOpen(await requestFromHeaders());
  if (gate.ok) redirect("/office");
  const { notice } = await searchParams;
  const configured = await passwordConfigured();
  return (
    <main className="login-shell" id="content">
      <div className="login-card">
        <p className="eyebrow">
          <Link href="/">Odd Job Rob</Link>
        </p>
        <h1>Office</h1>
        <p>Jobs, customers, and payments. This is the page to open from the field.</p>
        <Notice code={notice} />
        {configured ? (
          <form className="form-card" method="post" action="/api/auth/login">
            <label className="field">
              <span>Password</span>
              <input name="password" type="password" autoComplete="current-password" required />
            </label>
            <button className="button" type="submit">
              Unlock
            </button>
          </form>
        ) : (
          <>
            <p className="callout">
              Set the office password to open the job book. After it is saved, this page asks for it, including from a
              phone in the field. Then add Stripe and email on Admin.
            </p>
            <form className="form-card" method="post" action="/api/auth/setup">
              <label className="field">
                <span>Password, at least 8 characters</span>
                <input name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={200} />
              </label>
              <label className="field">
                <span>Type it again</span>
                <input name="confirm" type="password" autoComplete="new-password" required minLength={8} maxLength={200} />
              </label>
              <button className="button" type="submit">
                Save and unlock
              </button>
            </form>
          </>
        )}
        <p className="fine">
          Odd Job Rob is a <a href="https://nibrocsolutions.com">nibrocsolutions</a> company.
        </p>
      </div>
    </main>
  );
}
