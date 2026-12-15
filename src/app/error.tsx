"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="narrow site-main" id="content">
      <h1>Something went wrong.</h1>
      <p>The page did not load. Try it again.</p>
      <button className="button" type="button" onClick={() => reset()}>
        Try again
      </button>
    </main>
  );
}
