import { formatMoney } from "@/lib/format";
import { CATEGORY_LABELS, METHOD_LABELS, STATUS_LABELS } from "@/lib/labels";
import { noticeText } from "@/lib/notices";

export function Notice({ code }: { code?: string }) {
  const text = noticeText(code);
  if (!text) return null;
  const bad =
    code === "bad-password" ||
    code === "invalid" ||
    code === "too-many" ||
    code === "stripe-error" ||
    code === "send-failed" ||
    code === "needed" ||
    code === "no-password" ||
    code === "password-mismatch" ||
    code === "password-taken" ||
    code === "photo-type" ||
    code === "photo-size";
  return (
    <p className={bad ? "notice notice-bad" : "notice"} role="status">
      {text}
    </p>
  );
}

export function Money({ cents }: { cents: number }) {
  return <span className="money">{formatMoney(cents)}</span>;
}

export function StatusPill({ status }: { status: string }) {
  return <span className={`pill pill-${status}`}>{STATUS_LABELS[status] ?? status}</span>;
}

export function CategoryPill({ category }: { category: string }) {
  return <span className="pill">{CATEGORY_LABELS[category] ?? category}</span>;
}

export function MethodLabel({ method }: { method: string }) {
  return <>{METHOD_LABELS[method] ?? method}</>;
}

export function SampleTag({ sample }: { sample: boolean }) {
  if (!sample) return null;
  return <span className="pill pill-sample">Sample</span>;
}
