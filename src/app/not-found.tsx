import Link from "next/link";

export default function NotFound() {
  return (
    <main className="narrow site-main" id="content">
      <h1>That page is not here.</h1>
      <p>
        <Link href="/">Back to Odd Job Rob</Link>
      </p>
    </main>
  );
}
