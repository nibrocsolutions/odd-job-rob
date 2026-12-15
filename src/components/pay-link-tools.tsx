"use client";

import { useEffect, useState } from "react";

export function PayLinkTools({
  path,
  email,
  jobLabel,
}: {
  path: string;
  email: string;
  jobLabel: string;
}) {
  const [origin, setOrigin] = useState("");
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);
  const url = origin ? `${origin}${path}` : path;
  const safeEmail = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(email) ? email : "";
  const mailto = origin
    ? `mailto:${safeEmail}?subject=${encodeURIComponent(`Payment for ${jobLabel}`)}&body=${encodeURIComponent(
        `You can pay Odd Job Rob here:\n${url}\n`,
      )}`
    : undefined;

  return (
    <div className="stack">
      {mailto ? (
        <a className="button button-secondary" href={mailto}>
          Open in Mail
        </a>
      ) : null}
      <button
        type="button"
        className="button button-quiet"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            setCopied(true);
          } catch {
            setCopied(false);
          }
        }}
      >
        {copied ? "Copied" : "Copy link"}
      </button>
      <p className="fine">{url}</p>
    </div>
  );
}
