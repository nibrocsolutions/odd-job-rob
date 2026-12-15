import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { DeskNav } from "@/components/desk-nav";
import { officeOpen, publishedApp, requestFromHeaders } from "@/lib/auth";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
  title: "Office",
};

export default async function DeskLayout({ children }: { children: React.ReactNode }) {
  const gate = await officeOpen(await requestFromHeaders());
  if (!gate.ok) redirect("/office/login");
  return (
    <div className="desk">
      <header className="desk-bar">
        <div className="desk-bar-inner">
          <Link href="/office/profile" className="desk-id">
            <img className="avatar" src="/portrait" alt="" />
            <span>
              <strong>Odd Job Rob</strong>
              <span className="fine">{gate.preview ? "Preview data" : gate.name}</span>
            </span>
          </Link>
          {gate.via === "session" ? (
            <form method="post" action="/api/auth/logout">
              <button className="button button-quiet" type="submit">
                Lock
              </button>
            </form>
          ) : (
            <Link className="fine" href="/">
              Site
            </Link>
          )}
        </div>
        <div className="desk-bar-inner desk-nav-row">
          <DeskNav />
        </div>
      </header>
      <div className="desk-main" id="content">
        {!publishedApp() ? (
          <p className="notice">
            Local preview. The office is open as a simulated viewer, not a real sign-in.
          </p>
        ) : null}
        {gate.preview ? (
          <p className="notice">This preview keeps its own sample data and does not change the live shop.</p>
        ) : null}
        {children}
      </div>
    </div>
  );
}
